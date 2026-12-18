import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import { clientLedger, type Ledger } from "./balance";
import { todayCairo } from "./format";
import type { Appointment, Client, Expense, Package, Payment, Profile, Task } from "./types";

export interface Data {
  user: { id: string; email: string };
  profile: Profile | null;
  displayName: string;
  today: string;
  clients: Client[];
  clientMap: Map<string, Client>;
  tasks: Task[];
  packages: Package[];
  payments: Payment[];
  expenses: Expense[];
  appointments: Appointment[];
  ledgers: Map<string, Ledger>;
}

const num = <T extends object>(rows: T[] | null, keys: (keyof T)[]): T[] =>
  (rows ?? []).map((r) => {
    const o = { ...r };
    for (const k of keys) if (o[k] !== null && o[k] !== undefined) (o as Record<keyof T, unknown>)[k] = Number(o[k]);
    return o;
  });

/** المستخدم الحالي أو تحويل لصفحة الدخول */
export const requireUser = cache(async () => {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return { sb, user };
});

/**
 * كل بيانات المستخدم في طلب واحد لكل جدول.
 * الحجم المتوقع صغير (مئات الصفوف)، فالحساب في الذاكرة أبسط وأسرع من استعلامات كثيرة.
 */
async function loadData(): Promise<Data> {
  const { sb, user } = await requireUser();
  const [profile, clients, tasks, packages, payments, expenses, appointments] = await Promise.all([
    sb.from("profiles").select("id, display_name, business_name, monthly_goal").eq("id", user.id).maybeSingle(),
    sb.from("clients").select("id, name, phone, field, billing_type, monthly_fee, notes, archived, created_at").order("name"),
    sb.from("tasks").select("id, client_id, package_id, title, type, status, price, hours, due_date, notes, created_at, completed_at").order("created_at", { ascending: false }),
    sb.from("packages").select("id, client_id, name, price, status, created_at, completed_at").order("created_at", { ascending: false }),
    sb.from("payments").select("id, client_id, task_id, package_id, amount, method, paid_at, note, created_at").order("paid_at", { ascending: false }),
    sb.from("expenses").select("id, title, category, amount, monthly, spent_at, created_at").order("spent_at", { ascending: false }),
    sb.from("appointments").select("id, client_id, title, starts_at, notes, created_at").order("starts_at"),
  ]);
  const err = [clients, tasks, packages, payments, expenses, appointments].find((r) => r.error)?.error;
  if (err) throw new Error(`تعذّر تحميل البيانات: ${err.message}`);

  const c = num<Client>(clients.data, ["monthly_fee"]);
  const t = num<Task>(tasks.data, ["price", "hours"]);
  const k = num<Package>(packages.data, ["price"]);
  const p = num<Payment>(payments.data, ["amount"]);
  const ledgers = new Map<string, Ledger>();
  for (const cl of c)
    ledgers.set(
      cl.id,
      clientLedger(
        t.filter((x) => x.client_id === cl.id),
        p.filter((x) => x.client_id === cl.id),
        k.filter((x) => x.client_id === cl.id),
      ),
    );

  const prof = profile.data ? { ...profile.data, monthly_goal: profile.data.monthly_goal === null ? null : Number(profile.data.monthly_goal) } : null;
  return {
    user: { id: user.id, email: user.email ?? "" },
    profile: prof,
    displayName: prof?.display_name || user.email?.split("@")[0] || "",
    today: todayCairo(),
    clients: c,
    clientMap: new Map(c.map((x) => [x.id, x])),
    tasks: t,
    packages: k,
    payments: p,
    expenses: num<Expense>(expenses.data, ["amount"]),
    appointments: appointments.data ?? [],
    ledgers,
  };
}

export const getData = cache(loadData);
/** نسخة غير مخزنة مؤقتًا (بعد تعديل داخل نفس الطلب، مثل المساعد الذكي) */
export const getFreshData = loadData;
