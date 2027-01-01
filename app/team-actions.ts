"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/app/actions";
import { requireUser } from "@/lib/data";
import { notifyLater } from "@/lib/notify";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { todayCairo } from "@/lib/format";
import { assignTask, findAccount, inviteOf, isEmployee, isLinked, isOwnedBy, tableMissing, type Invite } from "@/lib/team";
import { REQUEST_TYPES, type RequestType } from "@/lib/requests";
import { assignSchema, fieldErrors, formObject, memberEditSchema, memberSchema } from "@/lib/validation";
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

/** حساب الدخول للموظف، أو null إن تعذّرت قراءته: عندها لا نغيّر شيئًا */
async function accountOf(id: string) {
  return (await supabaseAdmin().auth.admin.getUserById(id)).data.user;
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

export type MemberState = ActionState & { creds?: Creds; invited?: { name: string; email: string } };

export async function createMember(_: MemberState, fd: FormData): Promise<MemberState> {
  const { sb, user } = await requireOwner();
  const values = formObject(fd);
  const p = memberSchema.safeParse(values);
  if (!p.success) return { ok: false, errors: fieldErrors(p.error), values };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { ok: false, message: KEY_MISSING, values };
  const { count, error: cErr } = await sb.from("members").select("id", { count: "exact", head: true });
  if (cErr) return { ok: false, message: tableMissing(cErr) ? "شغّل ملف supabase/update.sql في Supabase أولًا." : "تعذّر الاتصال بقاعدة البيانات. حاول مرة أخرى.", values };
  if ((count ?? 0) >= MAX_MEMBERS) return { ok: false, message: "وصلت إلى الحد الأقصى لعدد الموظفين.", values };

  const password = tempPassword();
  const db = supabaseAdmin();
  const { data: prof } = await sb.from("profiles").select("display_name, business_name").eq("id", user.id).maybeSingle();
  const biz: string = prof?.business_name || prof?.display_name || "ابتكار";
  const addRow = (id: string, active = true) => db.from("members").insert({ id, owner_id: user.id, name: p.data.name, email: p.data.email, active, ...(fd.has("title") ? { title: p.data.title, job_description: p.data.job_description } : {}) });
  const ready = (id: string): MemberState => {
    notifyLater({
      userId: id,
      kind: "welcome",
      title: `أهلًا بك في فريق ${biz}`,
      body: "ستظهر هنا المهام المسندة إليك ومواعيدها، ومنها تسلّم عملك.",
      url: "/my",
      dedupeKey: "welcome",
      email: { subject: `حسابك في فريق ${biz} جاهز`, intro: `أنشأ لك ${biz} حسابًا لمتابعة مهامك وتسليمها. ادخل بهذا البريد وكلمة المرور المؤقتة التي ستصلك منه.`, cta: "تسجيل الدخول" },
    });
    revalidatePath("/", "layout");
    return { ok: true, stamp: Date.now(), creds: { name: p.data.name, email: p.data.email, password } };
  };
  const { data, error } = await db.auth.admin.createUser({
    email: p.data.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: p.data.name },
    app_metadata: { role: "employee", owner_id: user.id, temp_password: true },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || /already/i.test(error?.message ?? "")) return addExisting();
    console.error("[team] create", error?.code, error?.message);
    return { ok: false, message: "تعذّر إنشاء الحساب. حاول مرة أخرى.", values };
  }
  const ins = await addRow(data.user.id);
  if (ins.error) {
    console.error("[team] insert", ins.error.message);
    await db.auth.admin.deleteUser(data.user.id); // لا نترك حسابًا بلا فريق
    return { ok: false, message: "تعذّر إنشاء الحساب. حاول مرة أخرى.", values };
  }
  return ready(data.user.id);

  /**
   * البريد له حساب من قبل:
   * - لم يُفعَّل ولم يُستخدم قط: كأنه جديد، فيصبح حساب الموظف فورًا بكلمة مرور مؤقتة.
   * - مستخدم فعلًا: تصله دعوة يقبلها بنفسه ويبقى بكلمة مروره؛ وإلا لاستطاع أي شخص الاستيلاء على حساب غيره ببريده.
   */
  async function addExisting(): Promise<MemberState> {
    const fail: MemberState = { ok: false, message: "تعذّرت إضافة الموظف. حاول مرة أخرى.", values };
    const taken = (email: string): MemberState => ({ ok: false, errors: { email }, values });
    try {
      const u = await findAccount(p.data!.email);
      if (!u) return fail;
      if (u.id === user.id) return taken("هذا بريد حسابك أنت. اكتب بريد الموظف.");
      const { data: m, error: mErr } = await db.from("members").select("owner_id").eq("id", u.id).maybeSingle();
      if (mErr) throw mErr;
      if (m) return taken(m.owner_id === user.id ? "هذا الموظف في فريقك بالفعل. تجده في صفحة الفريق." : "هذا الحساب في فريق آخر. يُزال من ذلك الفريق أولًا، أو استخدم بريدًا آخر.");
      const unused = !u.email_confirmed_at && !u.last_sign_in_at;
      const row = await addRow(u.id, unused);
      if (row.error) throw row.error;
      const up = await db.auth.admin.updateUserById(
        u.id,
        unused ? { password, email_confirm: true, app_metadata: { role: "employee", owner_id: user.id, temp_password: true } } : { app_metadata: { invite: { owner: user.id, team: biz } satisfies Invite } },
      );
      if (up.error) {
        await db.from("members").delete().eq("id", u.id).eq("owner_id", user.id);
        throw up.error;
      }
      if (unused) return ready(u.id);
      notifyLater({
        userId: u.id,
        kind: "invite",
        title: `دعوة للانضمام إلى فريق ${biz}`,
        body: "افتحها واضغط «انضمام» لترى المهام المسندة إليك.",
        url: "/join",
        dedupeKey: `invite:${user.id}:${todayCairo()}`, // لا تتكرر في اليوم نفسه مهما أُلغيت وأُعيدت
        email: { subject: `دعوة للانضمام إلى فريق ${biz}`, intro: `يدعوك ${biz} إلى فريقه لتتابع مهامك وتسلّمها من حسابك الحالي. ادخل ببريدك وكلمة مرورك المعتادة ثم اضغط «انضمام».`, cta: "عرض الدعوة", note: "إن لم تكن تعرف المُرسل فتجاهل الرسالة؛ لا يتغير شيء في حسابك قبل أن تقبل." },
      });
      revalidatePath("/", "layout");
      return { ok: true, stamp: Date.now(), invited: { name: p.data!.name, email: p.data!.email } };
    } catch (e) {
      console.error("[team] existing", (e as Error).message);
      return fail;
    }
  }
}

/** تعديل الاسم والمسمى والوصف الوظيفي. البريد هو حساب الدخول فلا يتغير من هنا. */
export async function updateMember(_: ActionState, fd: FormData): Promise<ActionState> {
  const values = formObject(fd);
  const { user, member } = await ownMember(values.id);
  if (!member) return { ok: false, message: "الموظف غير موجود أو حُذف.", values };
  const p = memberEditSchema.safeParse(values);
  if (!p.success) return { ok: false, errors: fieldErrors(p.error), values };
  const db = supabaseAdmin();
  const { data: old } = await db.from("members").select("title, job_description, active").eq("id", member.id).maybeSingle();
  const { error } = await db.from("members").update(p.data).eq("id", member.id).eq("owner_id", user.id);
  if (error) return { ok: false, message: "تعذّر الحفظ. حاول مرة أخرى.", values };
  if (old?.active && p.data.job_description && (old?.job_description !== p.data.job_description || old?.title !== p.data.title))
    notifyLater({ userId: member.id, kind: "job", title: old?.job_description ? "حُدّث وصفك الوظيفي" : "أُضيف وصفك الوظيفي", body: p.data.title ? `المسمى: ${p.data.title}` : undefined, url: "/my/account" });
  revalidatePath("/", "layout");
  return { ok: true, message: "تم حفظ بيانات الموظف.", stamp: Date.now() };
}

/** كلمة مرور مؤقتة جديدة؛ تُنهي الجلسات المفتوحة ويختار الموظف كلمته عند الدخول */
export async function resetMember(id: string): Promise<{ error: string } | { creds: Creds }> {
  const { user, member } = await ownMember(id);
  if (!member) return { error: "الموظف غير موجود أو حُذف." };
  const account = await accountOf(member.id);
  if (!account) return { error: "تعذّر تعيين كلمة مرور جديدة. حاول مرة أخرى." };
  if (!isOwnedBy(account, user.id)) return { error: `يدخل ${member.name} بحسابه الخاص، فلا تتغير كلمة مروره من هنا. يستعيدها من «نسيت كلمة المرور؟» في صفحة الدخول.` };
  const password = tempPassword();
  const { error } = await supabaseAdmin().auth.admin.updateUserById(member.id, { password, app_metadata: { role: "employee", owner_id: user.id, temp_password: true } });
  return error ? { error: "تعذّر تعيين كلمة مرور جديدة. حاول مرة أخرى." } : { creds: { name: member.name, email: member.email, password } };
}

export async function setMemberActive(id: string, active: boolean): Promise<string | null> {
  const { user, member } = await ownMember(id);
  if (!member) return "الموظف غير موجود أو حُذف.";
  const db = supabaseAdmin();
  const account = await accountOf(member.id);
  if (!account) return "تعذّر تحديث الحساب. حاول مرة أخرى.";
  if (inviteOf(account)?.owner === user.id) return `لم يقبل ${member.name} الدعوة بعد.`;
  const { error } = await db.from("members").update({ active: !!active }).eq("id", member.id);
  if (error) return "تعذّر تحديث الحساب. حاول مرة أخرى.";
  if (!isOwnedBy(account, user.id)) {
    // حسابه الخاص: تتوقف عضويته في الفريق فقط، ويبقى دخوله إلى مساحته
    revalidatePath("/", "layout");
    return null;
  }
  // العمود active هو الحكم في كل طلب؛ والحظر يمنع تسجيل الدخول نفسه
  const ban = await db.auth.admin.updateUserById(member.id, { ban_duration: active ? "none" : "876000h" });
  revalidatePath("/", "layout");
  return ban.error && active ? "تعذّر تفعيل الدخول. حاول مرة أخرى." : null;
}

export async function deleteMember(id: string): Promise<string | null> {
  const { user, member } = await ownMember(id);
  if (!member) return null;
  const db = supabaseAdmin();
  const FAILED = "تعذّر حذف الموظف. حاول مرة أخرى.";
  const account = await accountOf(member.id);
  if (!account) return FAILED;
  if (isOwnedBy(account, user.id)) {
    const { error } = await db.auth.admin.deleteUser(member.id);
    revalidatePath("/", "layout");
    return error ? FAILED : null;
  }
  // حساب له صاحب: يخرج من الفريق أو تُلغى دعوته، ويبقى حسابه وبياناته كما كانت
  const { error } = await db.from("members").delete().eq("id", member.id).eq("owner_id", user.id);
  if (error) return FAILED;
  const [up] = await Promise.all([
    db.auth.admin.updateUserById(member.id, { app_metadata: { invite: null, ...(isLinked(account) ? { role: null, owner_id: null, linked: null, team: null } : {}) } }),
    db.from("notifications").delete().eq("owner_id", member.id).like("url", "/my%"),
  ]);
  if (up.error) console.error("[team] unlink", up.error.message); // الصف حُذف فلا يرى شيئًا، و/stopped تعيده إلى مساحته
  revalidatePath("/", "layout");
  return null;
}

// ---------- طلبات الموظفين ----------
export async function decideRequest(id: string, approve: boolean, reply: string): Promise<string | null> {
  const { sb } = await requireOwner();
  const text = z.string().trim().max(1000).safeParse(reply);
  if (!text.success) return "الرد أطول من المسموح (١٠٠٠ حرف).";
  // القراءة عبر RLS تثبت أن الطلب من موظف عند المستخدم نفسه
  const { data: r } = await sb.from("member_requests").select("id, member_id, type").eq("id", uuid.parse(id)).maybeSingle();
  if (!r) return "الطلب غير موجود.";
  const { data, error } = await supabaseAdmin()
    .from("member_requests")
    .update({ status: approve ? "approved" : "rejected", reply: text.data || null, decided_at: new Date().toISOString() })
    .eq("id", r.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return "تعذّر حفظ الرد. حاول مرة أخرى.";
  revalidatePath("/", "layout");
  if (!data) return "رُدّ على هذا الطلب أو ألغاه الموظف من قبل.";
  const title = `${approve ? "ووفق على طلبك" : "لم يُوافَق على طلبك"}: ${REQUEST_TYPES[r.type as RequestType]}`;
  notifyLater({ userId: r.member_id, kind: "request", title, body: text.data || undefined, url: "/my/requests", dedupeKey: `request:${r.id}`, email: { subject: title, cta: "عرض الطلب" } });
  return null;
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
