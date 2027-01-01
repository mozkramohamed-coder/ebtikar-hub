import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "./data";
import { isEmployee } from "./team";
import { supabaseAdmin } from "./supabase/admin";
import { ASK_TYPES, REQUEST_COLS, type MemberRequest } from "./requests";
import { hasStrategy, type Strategy } from "./strategy";
import { DELIVERY_COLS, type Delivery } from "./work";
import { owedAdvances } from "./accounts";
import type { Payslip, StaffEntry, TaskStatus } from "./types";

/** الموظف الحالي، أو تحويل لغيره. الحساب الموقوف لا يرى شيئًا حتى لو كانت جلسته مفتوحة. */
export const requireEmployee = cache(async () => {
  const { user } = await requireUser();
  if (!isEmployee(user)) redirect("/");
  const { data: m, error } = await supabaseAdmin().from("members").select("id, owner_id, name, active").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (!m?.active) redirect("/stopped");
  return { id: m.id as string, ownerId: m.owner_id as string, name: m.name as string, email: user.email ?? "" };
});

export const businessName = cache(async (ownerId: string) => {
  const { data } = await supabaseAdmin().from("profiles").select("display_name, business_name").eq("id", ownerId).maybeSingle();
  return (data?.business_name || data?.display_name || "ابتكار") as string;
});

export interface MyTask {
  id: string;
  title: string;
  type: string;
  status: TaskStatus;
  due_date: string | null;
  completed_at: string | null;
  client: string | null;
  /** أُعيدت للتعديل ولم يُسلَّم التعديل بعد */
  returned: boolean;
}

// الأعمدة بالاسم: السعر والساعات والملاحظات الداخلية لا تخرج من هنا أبدًا.
const TASK = "client_id, title, type, status, due_date, completed_at, clients(name)";
type Row = { client_id: string; title: string; type: string; status: TaskStatus; due_date: string | null; completed_at: string | null; clients: { name: string } | null };
const shape = (id: string, t: Row, showClient: boolean, last?: { feedback_at: string | null }): MyTask => ({
  id,
  title: t.title,
  type: t.type,
  status: t.status,
  due_date: t.due_date,
  completed_at: t.completed_at,
  client: showClient ? (t.clients?.name ?? null) : null,
  returned: (t.status === "doing" || t.status === "todo") && !!last?.feedback_at,
});

export async function myTasks(done: boolean, limit: number): Promise<{ list: MyTask[]; total: number }> {
  const me = await requireEmployee();
  let q = supabaseAdmin()
    .from("task_assignments")
    .select(`task_id, show_client, tasks!inner(${TASK}, task_deliveries(feedback_at, created_at))`, { count: "exact" })
    .eq("member_id", me.id)
    .eq("owner_id", me.ownerId);
  q = done ? q.eq("tasks.status", "done").order("tasks(completed_at)", { ascending: false }) : q.neq("tasks.status", "done").order("tasks(due_date)", { ascending: true, nullsFirst: false });
  const { data, error, count } = await q.order("task_id").limit(limit);
  if (error) throw error;
  const list = (data ?? []).map((a) => {
    const t = a.tasks as unknown as Row & { task_deliveries: { feedback_at: string | null; created_at: string }[] };
    return shape(a.task_id, t, a.show_client, [...t.task_deliveries].sort((x, y) => y.created_at.localeCompare(x.created_at))[0]);
  });
  return { list, total: count ?? list.length };
}

/** مهمة واحدة مسندة للموظف الحالي، أو null */
export async function myTask(id: string): Promise<(MyTask & { brief: string | null; seen: boolean; clientId: string | null; deliveries: Delivery[] }) | null> {
  const me = await requireEmployee();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = supabaseAdmin();
  const [a, d] = await Promise.all([
    db.from("task_assignments").select(`brief, show_client, seen_at, tasks!inner(${TASK})`).eq("task_id", id).eq("member_id", me.id).eq("owner_id", me.ownerId).maybeSingle(),
    // تسليماته هو فقط؛ لا يرى ما سلّمه موظف سابق على المهمة نفسها
    db.from("task_deliveries").select(DELIVERY_COLS).eq("task_id", id).eq("member_id", me.id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (a.error || d.error) throw a.error ?? d.error;
  if (!a.data) return null;
  const deliveries = (d.data ?? []) as Delivery[];
  const t = a.data.tasks as unknown as Row;
  return { ...shape(id, t, a.data.show_client, deliveries[0]), brief: a.data.brief, seen: !!a.data.seen_at, clientId: a.data.show_client ? t.client_id : null, deliveries };
}

// ---------- الوصف الوظيفي والاستراتيجيات والطلبات ----------
// هذه الجداول من 005_clients_strategy.sql؛ قبل تشغيله ترجع فارغة ولا يتوقف قسم الموظف.
export async function myJob(): Promise<{ title: string | null; job_description: string | null }> {
  const me = await requireEmployee();
  const { data } = await supabaseAdmin().from("members").select("title, job_description").eq("id", me.id).maybeSingle();
  return { title: data?.title ?? null, job_description: data?.job_description ?? null };
}

export interface MyStrategy {
  client_id: string;
  name: string;
  field: string | null;
  logo_path: string | null;
  strategy: Strategy;
}
/** الاستراتيجيات التي سمح صاحب النشاط لهذا الموظف برؤيتها. لا هاتف ولا أرقام مالية. */
export const myStrategies = cache(async (): Promise<MyStrategy[]> => {
  const me = await requireEmployee();
  const { data } = await supabaseAdmin()
    .from("strategy_viewers")
    .select("client_id, clients!inner(name, field, logo_path, archived, client_strategies(sections, files, updated_at))")
    .eq("member_id", me.id)
    .eq("owner_id", me.ownerId)
    .eq("clients.archived", false);
  return (data ?? [])
    .map((r) => {
      const c = r.clients as unknown as { name: string; field: string | null; logo_path: string | null; client_strategies: Strategy | null };
      return { client_id: r.client_id as string, name: c.name, field: c.field, logo_path: c.logo_path, strategy: c.client_strategies! };
    })
    .filter((x) => hasStrategy(x.strategy))
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
});

/** ما يظهر في قائمة الموظف: قسم العملاء عند وجود استراتيجية متاحة، والطلبات بعد تشغيل ملف التحديث */
export async function myMenu(): Promise<{ clients: boolean; requests: boolean }> {
  const me = await requireEmployee();
  const db = supabaseAdmin();
  const [v, r] = await Promise.all([
    db.from("strategy_viewers").select("client_id, clients!inner(archived, client_strategies!inner(client_id))", { count: "exact", head: true }).eq("member_id", me.id).eq("owner_id", me.ownerId).eq("clients.archived", false),
    db.from("member_requests").select("id", { count: "exact", head: true }).eq("member_id", me.id),
  ]);
  return { clients: !v.error && (v.count ?? 0) > 0, requests: !r.error && r.count !== null };
}

/** null: جدول الطلبات غير موجود بعد. الأنواع التي أُلغيت لا تظهر للموظف ولو كان أرسلها من قبل */
export async function myRequests(limit: number): Promise<{ list: MemberRequest[]; total: number } | null> {
  const me = await requireEmployee();
  const { data, error, count } = await supabaseAdmin().from("member_requests").select(REQUEST_COLS, { count: "exact" }).eq("member_id", me.id).in("type", ASK_TYPES).order("created_at", { ascending: false }).limit(limit);
  return error ? null : { list: (data ?? []) as unknown as MemberRequest[], total: count ?? 0 };
}

export interface MySalary {
  salary: number;
  /** سلف لم تُخصم بعد */
  owed: number;
  slips: (Pick<Payslip, "id" | "month" | "base" | "bonus" | "deduction" | "advance" | "method" | "paid_at">)[];
}
/** راتب الموظف الحالي وحده، وفقط إن سمح صاحب النشاط بظهوره. غير ذلك null، ولا يُرسل للمتصفح أي رقم */
export async function mySalary(): Promise<MySalary | null> {
  const me = await requireEmployee();
  const db = supabaseAdmin();
  const { data: s } = await db.from("staff").select("id, salary").eq("member_id", me.id).eq("owner_id", me.ownerId).eq("show_slip", true).maybeSingle();
  if (!s) return null;
  const [p, e] = await Promise.all([
    db.from("payslips").select("id, staff_id, month, base, bonus, deduction, advance, method, paid_at").eq("staff_id", s.id).order("month", { ascending: false }).limit(500),
    db.from("staff_entries").select("staff_id, kind, amount").eq("staff_id", s.id).eq("kind", "advance").limit(1000),
  ]);
  if (p.error || e.error) return null;
  const slips = (p.data ?? []).map((x) => ({ ...x, base: Number(x.base), bonus: Number(x.bonus), deduction: Number(x.deduction), advance: Number(x.advance) })) as Payslip[];
  const entries = (e.data ?? []).map((x) => ({ ...x, amount: Number(x.amount) })) as StaffEntry[];
  return { salary: Number(s.salary), owed: Math.max(0, owedAdvances(slips, entries).get(s.id) ?? 0), slips: slips.slice(0, 12) };
}
