"use server";

import { createClient, type User } from "@supabase/supabase-js";

import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { EMAIL, fieldErrors, formObject, loginSchema, registerSchema, resetSchema } from "@/lib/validation";
import type { ActionState } from "@/app/actions";
import { notifyLater } from "@/lib/notify";

export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  delete values.password;
  const parsed = loginSchema.safeParse(formObject(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") redirect(`/verify?email=${encodeURIComponent(parsed.data.email)}`);
    if (error.status === 429 || error.code === "over_request_rate_limit")
      return { message: "محاولات كثيرة متتالية. انتظر دقيقة ثم حاول مرة أخرى.", values };
    if (error.code === "user_banned") return { message: "هذا الحساب موقوف. تواصل مع صاحب العمل.", values };
    // رسالة واحدة للحالتين حتى لا نكشف وجود الحساب
    return { message: "البريد الإلكتروني أو كلمة المرور غير صحيحة.", values, errors: { password: " " } };
  }
  const next = safeNext(fd.get("next"));
  if (data.user.app_metadata?.invite && next === "/") redirect("/join");
  redirect(data.user.app_metadata?.role === "employee" ? employeeHome(data.user, next) : next);
}

/** وجهة الموظف بعد الدخول: كلمة المرور أولًا إن كانت مؤقتة، ثم الصفحة التي طلبها من قسمه */
const employeeHome = (u: User, next = "/my") => (u.app_metadata?.temp_password ? "/my/password" : /^\/(my|join)(\/|\?|$)/.test(next) ? next : "/my");

export async function register(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  delete values.password;
  delete values.confirm;
  const parsed = registerSchema.safeParse(formObject(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const sb = await supabaseServer();
  const { error } = await sb.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { display_name: parsed.data.name }, emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` },
  });
  if (error) {
    if (error.code === "weak_password") return { errors: { password: "كلمة المرور ضعيفة أو شائعة. اختر كلمة أقوى." }, values };
    if (error.code === "signup_disabled") return { message: "إنشاء الحسابات الجديدة متوقف حاليًا.", values };
    if (error.status === 429) return { message: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.", values };
    // لو البريد مسجّل نتصرف كأنه جديد (Supabase يرسل له تنبيهًا) حتى لا نكشف الحسابات
    if (error.code !== "user_already_exists") {
      console.error("[register]", error.code ?? error.status, error.message);
      return { message: `تعذّر إنشاء الحساب الآن. حاول بعد قليل، وإن تكرر الخطأ أبلغنا بالرمز: ${error.code ?? error.status ?? "غير معروف"}.`, values };
    }
  }
  redirect(`/verify?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function resendVerification(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = EMAIL.safeParse(fd.get("email") ?? "");
  if (!email.success) return { message: "البريد الإلكتروني غير صحيح." };
  const sb = await supabaseServer();
  const { error } = await sb.auth.resend({ type: "signup", email: email.data, options: { emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` } });
  if (error?.status === 429) return { message: "انتظر دقيقة قبل طلب رابط جديد." };
  return { ok: true, message: "أرسلنا رابط تفعيل جديدًا. تحقق من بريدك (وصندوق الرسائل غير المرغوب فيها).", stamp: Date.now() };
}

export async function forgotPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const email = EMAIL.safeParse(values.email ?? "");
  if (!email.success) return { errors: { email: email.error.issues[0].message }, values };
  const sb = await supabaseServer();
  const { error } = await sb.auth.resetPasswordForEmail(email.data, { redirectTo: `${siteUrl()}/auth/callback?next=/reset` });
  if (error?.status === 429) return { message: "طلبات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.", values };
  // نفس الرد سواء كان الحساب موجودًا أم لا
  return { ok: true, message: `لو كان ${email.data} مسجّلًا لدينا فستصلك رسالة فيها رابط لتعيين كلمة مرور جديدة خلال دقائق.`, stamp: Date.now() };
}

export async function resetPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = resetSchema.safeParse(formObject(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return { message: "انتهت صلاحية الرابط. اطلب رابطًا جديدًا من صفحة نسيت كلمة المرور." };
  const { error } = await sb.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { errors: { password: "اختر كلمة مرور مختلفة عن الحالية." } };
    if (error.code === "weak_password") return { errors: { password: "كلمة المرور ضعيفة أو شائعة. اختر كلمة أقوى." } };
    if (error.code === "insufficient_aal") return { message: "أكمل التحقق بخطوتين أولًا ثم أعد المحاولة." };
    return { message: "تعذّر تغيير كلمة المرور. حاول مرة أخرى." };
  }
  await clearTemp(user);
  notifyLater({
    userId: user.id,
    kind: "security",
    title: "تم تغيير كلمة المرور",
    body: "تم تغيير كلمة مرور حسابك بنجاح.",
    url: "/settings#security",
    security: true,
    email: {
      subject: "تم تغيير كلمة مرور حسابك في ابتكار",
      intro: "نؤكد لك أن كلمة مرور حسابك تغيّرت الآن.",
      note: "لو لم تكن أنت من غيّرها، اطلب رابط استعادة كلمة المرور فورًا وفعّل التحقق بخطوتين من الإعدادات.",
      cta: "مراجعة إعدادات الأمان",
    },
  });
  redirect(user.app_metadata?.role === "employee" ? "/my" : "/?toast=password");
}

/** أول دخول للموظف: يستبدل كلمة المرور المؤقتة بكلمة يختارها */
export async function firstPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = resetSchema.safeParse(formObject(fd));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user?.email || !user.app_metadata?.temp_password) return { message: "انتهت الجلسة. سجّل الدخول مرة أخرى." };
  const { password } = parsed.data;
  const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const same = await probe.auth.signInWithPassword({ email: user.email, password });
  if (!same.error) {
    await probe.auth.signOut({ scope: "local" });
    return { errors: { password: "اختر كلمة مرور مختلفة عن المؤقتة." } };
  }
  // كلمة المرور والعلامة معًا في طلب واحد: إما أن يتغيرا كلاهما أو لا يتغير شيء
  const { error } = await supabaseAdmin().auth.admin.updateUserById(user.id, { password, app_metadata: { ...user.app_metadata, temp_password: false } });
  if (error) return error.code === "weak_password" ? { errors: { password: "كلمة المرور ضعيفة أو شائعة. اختر كلمة أقوى." } } : { message: "تعذّر حفظ كلمة المرور. حاول مرة أخرى." };
  // تغييرها من الخادم ينهي الجلسات المفتوحة، فنبدأ جلسة جديدة
  const again = await sb.auth.signInWithPassword({ email: user.email, password });
  redirect(again.error ? "/login" : "/my");
}

/** الموظف الذي استعاد كلمته من البريد لا يُطلب منه تغييرها مرة أخرى */
async function clearTemp(user: User) {
  if (!user.app_metadata?.temp_password || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  await supabaseAdmin().auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, temp_password: false } });
}

export async function logout() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

/** تغيير كلمة المرور من الإعدادات: يتحقق من الحالية أولًا */
export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = resetSchema.safeParse(formObject(fd));
  const current = String(fd.get("current") ?? "");
  const errors = parsed.success ? {} : fieldErrors(parsed.error);
  if (!current) errors.current = "اكتب كلمة المرور الحالية";
  if (Object.keys(errors).length || !parsed.success) return { errors };
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user?.email) return { message: "انتهت الجلسة. سجّل الدخول مرة أخرى." };
  // نتحقق بعميل منفصل بلا كوكيز، حتى لا تُستبدل جلسة المستخدم الحالية (ومستوى التحقق بخطوتين)
  const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const check = await probe.auth.signInWithPassword({ email: user.email, password: current });
  if (!check.error) await probe.auth.signOut({ scope: "local" });
  if (check.error) return { errors: { current: check.error.status === 429 ? "محاولات كثيرة، انتظر دقيقة." : "كلمة المرور الحالية غير صحيحة" } };
  const { error } = await sb.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { errors: { password: "اختر كلمة مرور مختلفة عن الحالية." } };
    if (error.code === "weak_password") return { errors: { password: "كلمة المرور ضعيفة أو شائعة. اختر كلمة أقوى." } };
    if (error.code === "insufficient_aal") return { message: "أكمل التحقق بخطوتين أولًا." };
    return { message: "تعذّر تغيير كلمة المرور." };
  }
  notifyLater({
    userId: user.id,
    kind: "security",
    title: "تم تغيير كلمة المرور",
    body: "تم تغيير كلمة مرور حسابك من صفحة الإعدادات.",
    url: "/settings#security",
    security: true,
    email: { subject: "تم تغيير كلمة مرور حسابك في ابتكار", note: "لو لم تكن أنت، استعد حسابك فورًا من صفحة «نسيت كلمة المرور».", cta: "مراجعة الأمان" },
  });
  return { ok: true, message: "تم تغيير كلمة المرور.", stamp: Date.now() };
}

/** تنبيه أمني بالبريد عند تفعيل/إلغاء التحقق بخطوتين (يُستدعى من المتصفح بعد نجاح العملية) */
export async function mfaChanged(enabled: boolean) {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return;
  const { data } = await sb.auth.mfa.listFactors();
  const really = (data?.totp?.length ?? 0) > 0;
  if (really !== enabled) return; // لا نرسل تنبيهًا لا يطابق الحالة الفعلية
  notifyLater({
    userId: user.id,
    kind: "security",
    title: enabled ? "تم تفعيل التحقق بخطوتين" : "تم إيقاف التحقق بخطوتين",
    body: enabled ? "حسابك الآن محمي برمز من تطبيق المصادقة عند كل تسجيل دخول." : "لم يعد تسجيل الدخول يطلب رمز التحقق.",
    url: "/settings#security",
    security: true,
    email: { subject: enabled ? "تم تفعيل التحقق بخطوتين على حسابك" : "تم إيقاف التحقق بخطوتين على حسابك", note: "لو لم تكن أنت، غيّر كلمة المرور فورًا.", cta: "مراجعة الأمان" },
  });
}
