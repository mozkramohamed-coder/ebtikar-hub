import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "./data";
import { isEmployee } from "./team";
import { supabaseAdmin } from "./supabase/admin";
import { DELIVERY_COLS, type Delivery } from "./work";
import type { TaskStatus } from "./types";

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
const TASK = "title, type, status, due_date, completed_at, clients(name)";
type Row = { title: string; type: string; status: TaskStatus; due_date: string | null; completed_at: string | null; clients: { name: string } | null };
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
export async function myTask(id: string): Promise<(MyTask & { brief: string | null; seen: boolean; deliveries: Delivery[] }) | null> {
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
  return { ...shape(id, a.data.tasks as unknown as Row, a.data.show_client, deliveries[0]), brief: a.data.brief, seen: !!a.data.seen_at, deliveries };
}
