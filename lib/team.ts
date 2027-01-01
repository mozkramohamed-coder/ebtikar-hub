import "server-only";
import { after } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { fmtDateFull, todayCairo } from "./format";
import { notify } from "./notify";
import { count } from "./plural";
import { supabaseAdmin } from "./supabase/admin";
import { BUCKET } from "./work";

export const isEmployee = (u: User) => u.app_metadata?.role === "employee";

/** دعوة لصاحب حساب قائم، تُحفظ في app_metadata فلا يكتبها إلا الخادم */
export interface Invite {
  owner: string;
  team: string;
}
export const inviteOf = (u: User) => (u.app_metadata?.invite as Invite | null | undefined) ?? null;
/** انضم بحسابه الخاص: له مساحة مستقلة، وكلمة مروره وحسابه ملكه لا ملك صاحب الفريق */
export const isLinked = (u: User) => u.app_metadata?.linked === true;
/** حساب أنشأه صاحب النشاط لموظفه: هو وحده ما يصح تغيير كلمة مروره أو حذفه من هنا */
export const isOwnedBy = (u: User, owner: string) => isEmployee(u) && !isLinked(u) && u.app_metadata?.owner_id === owner;

/** حساب الدخول بهذا البريد. واجهة Supabase لا تبحث بالبريد، فنمر على الصفحات (ألف حساب في كل طلب) */
export async function findAccount(email: string): Promise<User | null> {
  const api = supabaseAdmin().auth.admin;
  for (let page = 1, seen = 0; page <= 50; page++) {
    const { data, error } = await api.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit;
    seen += data.users.length;
    const total = (data as { total?: number }).total;
    if (!data.users.length || (total && seen >= total)) return null;
  }
  return null;
}

/** الموظفون غير المفعّلين نوعان: موقوف، ومدعو لم يقبل بعد. نسأل عن هؤلاء وحدهم، وهم قلة */
export async function pendingInvites(owner: string, inactive: string[]): Promise<Set<string>> {
  if (!inactive.length || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Set();
  const api = supabaseAdmin().auth.admin;
  const users = await Promise.all(inactive.map((id) => api.getUserById(id).then((r) => r.data.user, () => null)));
  return new Set(users.filter((u) => u && inviteOf(u)?.owner === owner).map((u) => u!.id));
}
/** الجدول غير موجود: لم يُشغَّل ملف 004_team.sql بعد */
export const tableMissing = (e: { code?: string } | null | undefined) => e?.code === "PGRST205" || e?.code === "42P01";

export interface AssignInput {
  assignee: string | null;
  brief: string | null;
  show_client: boolean;
}

/** يسند المهمة أو يلغي إسنادها، ويبلّغ الموظف عند الإسناد الجديد أو تغيّر الموعد. يرجّع رسالة خطأ أو null */
export async function assignTask(sb: SupabaseClient, taskId: string, a: AssignInput, oldDue?: string | null): Promise<string | null> {
  const { data: old, error: readError } = await sb.from("task_assignments").select("member_id").eq("task_id", taskId).maybeSingle();
  if (readError) return "تعذّر حفظ الإسناد. حاول مرة أخرى.";
  if (!a.assignee) {
    if (!old) return null;
    const { error } = await sb.from("task_assignments").delete().eq("task_id", taskId);
    return error ? "تعذّر إلغاء الإسناد. حاول مرة أخرى." : null;
  }
  const isNew = old?.member_id !== a.assignee;
  const { error } = await sb
    .from("task_assignments")
    .upsert({ task_id: taskId, member_id: a.assignee, brief: a.brief, show_client: a.show_client, ...(isNew ? { assigned_at: new Date().toISOString(), seen_at: null } : {}) }, { onConflict: "task_id" });
  if (error) return error.message.includes("member_not_found") ? "الموظف غير موجود أو حُذف." : "تعذّر حفظ الإسناد. حاول مرة أخرى.";

  after(async () => {
    const { data: t } = await sb.from("tasks").select("title, status, due_date").eq("id", taskId).maybeSingle();
    if (!t || t.status === "done") return;
    if (isNew) await notifyAssigned(a.assignee!, [{ id: taskId, title: t.title, due_date: t.due_date }]);
    else if (oldDue !== undefined && oldDue !== t.due_date) await notifyDue(sb, taskId);
  });
  return null;
}

const dueText = (d: string | null) => (d ? fmtDateFull(d) : "بلا موعد محدد");

/** يبلّغ الموظف بما أُسند إليه: رسالة واحدة مهما كان عدد المهام */
export async function notifyAssigned(memberId: string, tasks: { id: string; title: string; due_date: string | null }[], dedupeKey?: string) {
  const [t] = tasks;
  if (!t) return;
  if (tasks.length === 1) {
    const title = `مهمة جديدة: ${t.title}`;
    const due = dueText(t.due_date);
    await notify({ userId: memberId, kind: "assigned", title, body: `موعد التسليم: ${due}`, url: `/my/t/${t.id}`, dedupeKey, email: { subject: title, lines: [{ label: "المهمة", value: t.title }, { label: "موعد التسليم", value: due }], cta: "افتح المهمة" } });
    return;
  }
  const title = `أُسندت إليك ${count(tasks.length, "task")}`;
  const list = [...tasks].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const SHOWN = 25;
  await notify({
    userId: memberId,
    kind: "assigned",
    title,
    body: `${list.slice(0, 3).map((x) => x.title).join("، ")}${list.length > 3 ? " وغيرها" : ""}`,
    url: "/my",
    dedupeKey,
    email: {
      subject: title,
      intro: list.length > SHOWN ? `هذه أقربها موعدًا، والباقي في صفحة مهامك.` : "هذه مهامك الجديدة ومواعيد تسليمها.",
      items: list.slice(0, SHOWN).map((x) => `${x.title}: ${dueText(x.due_date)}`),
      cta: "افتح مهامي",
    },
  });
}

/** يبلّغ الموظف بتغيّر موعد مهمته. لا يفعل شيئًا إن لم تكن مسندة أو كانت مسلّمة */
export async function notifyDue(sb: SupabaseClient, taskId: string) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  const { data } = await sb.from("task_assignments").select("member_id, tasks(title, status, due_date)").eq("task_id", taskId).maybeSingle();
  const t = data?.tasks as unknown as { title: string; status: string; due_date: string | null } | null;
  if (!data || !t || t.status === "done") return;
  const due = dueText(t.due_date);
  const title = `تغيّر موعد التسليم: ${t.title}`;
  await notify({ userId: data.member_id, kind: "assigned", title, body: `الموعد الجديد: ${due}`, url: `/my/t/${taskId}`, email: { subject: title, lines: [{ label: "المهمة", value: t.title }, { label: "موعد التسليم", value: due }], cta: "افتح المهمة" } });
}

/** يبلّغ الموظف باعتماد عمله. يُستدعى بعد الرد، ولا يفعل شيئًا إن لم تكن المهمة مسندة */
export async function notifyApproved(sb: SupabaseClient, taskId: string) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  const { data } = await sb.from("task_assignments").select("member_id, tasks(title)").eq("task_id", taskId).maybeSingle();
  const title = (data?.tasks as unknown as { title: string } | null)?.title;
  if (!data || !title) return;
  await notify({
    userId: data.member_id,
    kind: "approved",
    title: `اعتُمد عملك: ${title}`,
    body: "اكتملت المهمة. شكرًا لك.",
    url: `/my/t/${taskId}`,
    dedupeKey: `approved:${taskId}:${todayCairo()}`,
    email: { subject: `اعتُمد عملك: ${title}`, cta: "عرض المهمة" },
  });
}

export const taskFolder = (ownerId: string, taskId: string) => `${ownerId}/${taskId}`;

/** الملفات الموجودة فعلًا في مخزن المهمة بأحجامها الحقيقية */
export async function storedFiles(folder: string) {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).list(folder, { limit: 1000 });
  if (error) throw error;
  return new Map((data ?? []).map((o) => [`${folder}/${o.name}`, Number(o.metadata?.size ?? 0)]));
}

/** حذف المهمة يحذف سجلاتها تلقائيًا؛ أما ملفاتها فتُحذف هنا بعد الرد حتى لا تبقى في التخزين */
export function purgeTaskFiles(ownerId: string, taskIds: string[]) {
  if (!taskIds.length || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  after(async () => {
    try {
      const box = supabaseAdmin().storage.from(BUCKET);
      for (let i = 0; i < taskIds.length; i += 10) {
        const lists = await Promise.all(
          taskIds.slice(i, i + 10).map(async (id) => (await box.list(taskFolder(ownerId, id), { limit: 1000 })).data?.map((o) => `${taskFolder(ownerId, id)}/${o.name}`) ?? []),
        );
        const paths = lists.flat();
        if (paths.length) await box.remove(paths);
      }
    } catch (e) {
      console.error("[task-files]", (e as Error).message);
    }
  });
}
