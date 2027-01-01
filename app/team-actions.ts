"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/app/actions";
import { requireUser } from "@/lib/data";
import { notifyLater } from "@/lib/notify";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { assignTask, isEmployee, tableMissing } from "@/lib/team";
import { assignSchema, fieldErrors, formObject, memberSchema } from "@/lib/validation";
import { BUCKET, DELIVERY_COLS, MAX_MEMBERS, type Delivery } from "@/lib/work";

export interface Creds {
  name: string;
  email: string;
  password: string;
}
const uuid = z.string().uuid();
const KEY_MISSING = "حسابات الموظفين تحتاج SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel.";

/** صاحب النشاط فقط؛ حساب الموظف لا يدير فريقًا */
async function requireOwner() {
  const r = await requireUser();
  if (isEmployee(r.user)) throw new Error("forbidden");
  return r;
}

/** كلمة مرور مؤقتة سهلة القراءة: بلا أحرف متشابهة */
function tempPassword(): string {
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join("");
  return [pick("abcdefghjkmnpqrstuvwxyz", 4), pick("23456789", 4), pick("abcdefghjkmnpqrstuvwxyz", 4)].join("-");
}

/** الموظف كما يراه صاحبه (RLS تمنع رؤية موظفي غيره) */
async function ownMember(id: string) {
  const { sb, user } = await requireOwner();
  const { data } = await sb.from("members").select("id, name, email").eq("id", uuid.parse(id)).maybeSingle();
  return { user, member: data as { id: string; name: string; email: string } | null };
}

export async function createMember(_: ActionState & { creds?: Creds }, fd: FormData): Promise<ActionState & { creds?: Creds }> {
  const { sb, user } = await requireOwner();
  const values = formObject(fd);
  const p = memberSchema.safeParse(values);
  if (!p.success) return { ok: false, errors: fieldErrors(p.error), values };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { ok: false, message: KEY_MISSING, values };
  const { count, error: cErr } = await sb.from("members").select("id", { count: "exact", head: true });
  if (cErr) return { ok: false, message: tableMissing(cErr) ? "شغّل ملف 004_team.sql في Supabase أولًا." : "تعذّر الاتصال بقاعدة البيانات. حاول مرة أخرى.", values };
  if ((count ?? 0) >= MAX_MEMBERS) return { ok: false, message: "وصلت إلى الحد الأقصى لعدد الموظفين.", values };

  const password = tempPassword();
  const db = supabaseAdmin();
  const { data, error } = await db.auth.admin.createUser({
    email: p.data.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: p.data.name },
    app_metadata: { role: "employee", owner_id: user.id, temp_password: true },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || /already/i.test(error?.message ?? "")) return { ok: false, errors: { email: "هذا البريد له حساب بالفعل. استخدم بريدًا آخر." }, values };
    console.error("[team] create", error?.code, error?.message);
    return { ok: false, message: "تعذّر إنشاء الحساب. حاول مرة أخرى.", values };
  }
  const ins = await db.from("members").insert({ id: data.user.id, owner_id: user.id, name: p.data.name, email: p.data.email });
  if (ins.error) {
    console.error("[team] insert", ins.error.message);
    await db.auth.admin.deleteUser(data.user.id); // لا نترك حسابًا بلا فريق
    return { ok: false, message: "تعذّر إنشاء الحساب. حاول مرة أخرى.", values };
  }
  const { data: prof } = await sb.from("profiles").select("display_name, business_name").eq("id", user.id).maybeSingle();
  const biz = prof?.business_name || prof?.display_name || "ابتكار";
  notifyLater({
    userId: data.user.id,
    kind: "welcome",
    title: `أهلًا بك في فريق ${biz}`,
    body: "ستظهر هنا المهام المسندة إليك ومواعيدها، ومنها تسلّم عملك.",
    url: "/my",
    dedupeKey: "welcome",
    email: { subject: `حسابك في فريق ${biz} جاهز`, intro: `أنشأ لك ${biz} حسابًا لمتابعة مهامك وتسليمها. ادخل بهذا البريد وكلمة المرور المؤقتة التي ستصلك منه.`, cta: "تسجيل الدخول" },
  });
  revalidatePath("/", "layout");
  return { ok: true, stamp: Date.now(), creds: { name: p.data.name, email: p.data.email, password } };
}

/** كلمة مرور مؤقتة جديدة؛ تُنهي الجلسات المفتوحة ويختار الموظف كلمته عند الدخول */
export async function resetMember(id: string): Promise<{ error: string } | { creds: Creds }> {
  const { user, member } = await ownMember(id);
  if (!member) return { error: "الموظف غير موجود أو حُذف." };
  const password = tempPassword();
  const { error } = await supabaseAdmin().auth.admin.updateUserById(member.id, { password, app_metadata: { role: "employee", owner_id: user.id, temp_password: true } });
  return error ? { error: "تعذّر تعيين كلمة مرور جديدة. حاول مرة أخرى." } : { creds: { name: member.name, email: member.email, password } };
}

export async function setMemberActive(id: string, active: boolean): Promise<string | null> {
  const { member } = await ownMember(id);
  if (!member) return "الموظف غير موجود أو حُذف.";
  const db = supabaseAdmin();
  const { error } = await db.from("members").update({ active: !!active }).eq("id", member.id);
  if (error) return "تعذّر تحديث الحساب. حاول مرة أخرى.";
  // العمود active هو الحكم في كل طلب؛ والحظر يمنع تسجيل الدخول نفسه
  const ban = await db.auth.admin.updateUserById(member.id, { ban_duration: active ? "none" : "876000h" });
  revalidatePath("/", "layout");
  return ban.error && active ? "تعذّر تفعيل الدخول. حاول مرة أخرى." : null;
}

export async function deleteMember(id: string): Promise<string | null> {
  const { member } = await ownMember(id);
  if (!member) return null;
  const { error } = await supabaseAdmin().auth.admin.deleteUser(member.id);
  revalidatePath("/", "layout");
  return error ? "تعذّر حذف الموظف. حاول مرة أخرى." : null;
}

// ---------- إسناد المهام ومراجعة التسليم ----------
export async function saveAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireOwner();
  const values = formObject(fd);
  const p = assignSchema.safeParse(values);
  if (!p.success) return { ok: false, errors: fieldErrors(p.error), values };
  const e = await assignTask(sb, uuid.parse(values.id), p.data);
  if (e) return { ok: false, message: e, values };
  revalidatePath("/", "layout");
  return { ok: true, message: p.data.assignee ? "أُسندت المهمة وحُفظت التعليمات." : "أُلغي إسناد المهمة.", stamp: Date.now() };
}

export async function getWork(taskId: string): Promise<{ error: string } | { seen_at: string | null; deliveries: (Delivery & { by: string | null })[] }> {
  const { sb } = await requireOwner();
  const id = uuid.parse(taskId);
  const [a, d] = await Promise.all([
    sb.from("task_assignments").select("seen_at").eq("task_id", id).maybeSingle(),
    sb.from("task_deliveries").select(`${DELIVERY_COLS}, members(name)`).eq("task_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (a.error || d.error) return { error: "تعذّر تحميل التسليمات. حاول مرة أخرى." };
  return {
    seen_at: a.data?.seen_at ?? null,
    deliveries: (d.data ?? []).map(({ members, ...x }) => ({ ...(x as unknown as Delivery), by: (members as unknown as { name: string } | null)?.name ?? null })),
  };
}

/** يعيد العمل للموظف مع ملاحظات التعديل */
export async function requestChanges(deliveryId: string, text: string): Promise<string | null> {
  const { sb } = await requireOwner();
  const note = z.string().trim().min(1).max(2000).safeParse(text);
  if (!note.success) return "اكتب المطلوب تعديله (٢٠٠٠ حرف على الأكثر).";
  const { data, error } = await sb.from("task_deliveries").update({ feedback: note.data, feedback_at: new Date().toISOString() }).eq("id", uuid.parse(deliveryId)).select("task_id, tasks(title)").maybeSingle();
  if (error || !data) return "تعذّر إرسال الملاحظات. حاول مرة أخرى.";
  const up = await sb.from("tasks").update({ status: "doing", completed_at: null }).eq("id", data.task_id);
  const { data: a } = await sb.from("task_assignments").select("member_id").eq("task_id", data.task_id).maybeSingle();
  const title = (data.tasks as unknown as { title: string } | null)?.title ?? "";
  if (a)
    notifyLater({
      userId: a.member_id,
      kind: "returned",
      title: `مطلوب تعديل: ${title}`,
      body: note.data.slice(0, 300),
      url: `/my/t/${data.task_id}`,
      email: { subject: `مطلوب تعديل: ${title}`, cta: "افتح المهمة" },
    });
  revalidatePath("/", "layout");
  return up.error ? "أُرسلت الملاحظات، لكن تعذّر تغيير حالة المهمة." : null;
}

/** رابط تنزيل صالح لدقيقتين. قراءة التسليم عبر RLS هي التي تثبت أن الملف ملك المستخدم. */
export async function deliveryFileUrl(deliveryId: string, path: string): Promise<{ error: string } | { url: string }> {
  const { sb } = await requireOwner();
  const { data } = await sb.from("task_deliveries").select("files").eq("id", uuid.parse(deliveryId)).maybeSingle();
  const f = (data?.files as Delivery["files"] | undefined)?.find((x) => x.path === path);
  if (!f) return { error: "الملف غير موجود." };
  const { data: s, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(f.path, 120);
  // نضيف الاسم هنا: خيار download في المكتبة يرمّزه مرتين فيصل الاسم العربي رموزًا
  return error ? { error: "تعذّر تنزيل الملف. حاول مرة أخرى." } : { url: `${s.signedUrl}&download=${encodeURIComponent(f.name)}` };
}
