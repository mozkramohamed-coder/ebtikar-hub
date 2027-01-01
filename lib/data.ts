import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import { clientLedger, type Ledger } from "./balance";
import { fetchAll } from "./fetch-all";
import { todayCairo } from "./format";
import { isEmployee } from "./team";
import { salaryCosts } from "./accounts";
import type { Appointment, Assignment, CashMove, Client, Expense, Member, Package, Payment, Payslip, Profile, Staff, StaffEntry, Task } from "./types";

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
  /** المصروفات المدفوعة */
  expenses: Expense[];
  /** فواتير عليك لم تُدفع بعد، الأقرب موعدًا أولًا */
  bills: Expense[];
  /** كل ما خرج على العمل: المصروفات والرواتب والسلف */
  costs: Expense[];
  staff: Staff[];
  payslips: Payslip[];
  entries: StaffEntry[];
  moves: CashMove[];
  appointments: Appointment[];
  ledgers: Map<string, Ledger>;
  /** null: جداول الفريق غير موجودة بعد (004_team.sql لم يُشغَّل) */
  team: Member[] | null;
  /** أعمدة 005_clients_strategy.sql موجودة: الشعارات والتفاصيل والاستراتيجية وطلبات الموظفين */
  hub: boolean;
  /** جداول 006_accounting.sql موجودة: المرتبات والخزنة والفواتير المؤجلة */
  acc: boolean;
}

const num = <T extends object>(rows: T[] | null, keys: (keyof T)[]): T[] =>
  (rows ?? []).map((r) => {
    const o = { ...r };
    for (const k of keys) if (o[k] !== null && o[k] !== undefined) (o as Record<keyof T, unknown>)[k] = Number(o[k]);
    return o;
  });

const byClient = <T extends { client_id: string }>(rows: T[]) => {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const l = m.get(r.client_id);
    if (l) l.push(r);
    else m.set(r.client_id, [r]);
  }
  return m;
};

const CLIENT_COLS = "id, name, phone, field, billing_type, monthly_fee, notes, archived, created_at";
const CLIENT_COLS_HUB = `${CLIENT_COLS}, kind, contact_name, email, website, address, about, pay_day, logo_path`;
const EXPENSE_COLS = "id, title, category, amount, monthly, spent_at, created_at";
const MEMBER_COLS = "id, name, email, active, created_at";

/** يقرأ بالأعمدة الجديدة، وإن لم يُشغَّل ملف التحديث بعد فبالأعمدة القديمة حتى لا تتوقف المنصة */
async function withNew<T>(full: () => Promise<T[]>, base: () => Promise<T[]>): Promise<{ rows: T[]; full: boolean }> {
  try {
    return { rows: await full(), full: true };
  } catch (e) {
    if (!/does not exist/.test((e as Error).message)) throw e;
    return { rows: await base(), full: false };
  }
}

/** جدول جديد: يرجع فارغًا إن لم يكن موجودًا بعد */
const newTable = <T>(page: Parameters<typeof fetchAll<T>>[0]): Promise<T[]> =>
  fetchAll<T>(page).catch((e: Error) => {
    if (/could not find the table|does not exist/i.test(e.message)) return [];
    throw e;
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
 * كل بيانات المستخدم بطلب واحد لكل جدول (وعلى دفعات إن تجاوزت ألف صف)، كلها على التوازي.
 * الحجم المتوقع صغير، فالحساب في الذاكرة أبسط وأسرع من استعلامات كثيرة.
 */
async function loadData(): Promise<Data> {
  const { sb, user } = await requireUser();
  if (isEmployee(user)) redirect("/my");
  const clientRows = (cols: string) => () => fetchAll<Client>((a, b) => sb.from("clients").select(cols).order("name").order("id").range(a, b) as unknown as PromiseLike<{ data: Client[] | null; error: { message: string } | null }>);
  const memberRows = (cols: string) => () => fetchAll<Member>((a, b) => sb.from("members").select(cols).order("name").order("id").range(a, b) as unknown as PromiseLike<{ data: Member[] | null; error: { message: string } | null }>);
  const expenseRows = (cols: string) => () => fetchAll<Expense>((a, b) => sb.from("expenses").select(cols).order("spent_at", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b) as unknown as PromiseLike<{ data: Expense[] | null; error: { message: string } | null }>);
  const [profile, { rows: clients, full: hub }, tasks, packages, payments, { rows: allExpenses, full: acc }, appointments, team, assigned, staffRows, payslips, entries, moves] = await Promise.all([
    sb.from("profiles").select("id, display_name, business_name, monthly_goal").eq("id", user.id).maybeSingle(),
    withNew(clientRows(CLIENT_COLS_HUB), clientRows(CLIENT_COLS)),
    fetchAll<Task>((a, b) => sb.from("tasks").select("id, client_id, package_id, title, type, status, price, hours, due_date, notes, created_at, completed_at").order("created_at", { ascending: false }).order("id").range(a, b)),
    fetchAll<Package>((a, b) => sb.from("packages").select("id, client_id, name, price, status, created_at, completed_at").order("created_at", { ascending: false }).order("id").range(a, b)),
    fetchAll<Payment>((a, b) => sb.from("payments").select("id, client_id, task_id, package_id, amount, method, paid_at, note, created_at").order("paid_at", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b)),
    withNew(expenseRows(`${EXPENSE_COLS}, method, paid`), expenseRows(EXPENSE_COLS)),
    fetchAll<Appointment>((a, b) => sb.from("appointments").select("id, client_id, title, starts_at, notes, created_at").order("starts_at").order("id").range(a, b)),
    // الفريق ميزة إضافية: تعذّر قراءته لا يوقف المنصة
    withNew(memberRows(`${MEMBER_COLS}, title, job_description`), memberRows(MEMBER_COLS)).then((r) => r.rows, () => null),
    fetchAll<Omit<Assignment, "name"> & { task_id: string }>((a, b) => sb.from("task_assignments").select("task_id, member_id, brief, show_client").order("task_id").range(a, b)).catch(() => []),
    // الجداول الأربعة من 006_accounting.sql. غيابها لا يوقف المنصة، أما أي خطأ آخر فيظهر حتى لا تُعرض أرقام ناقصة
    newTable<Staff>((a, b) => sb.from("staff").select("id, member_id, name, title, salary, started_on, active, show_slip").order("name").order("id").range(a, b)),
    newTable<Payslip>((a, b) => sb.from("payslips").select("id, staff_id, month, base, bonus, deduction, advance, method, paid_at, note, created_at").order("paid_at", { ascending: false }).order("id").range(a, b)),
    newTable<StaffEntry>((a, b) => sb.from("staff_entries").select("id, staff_id, request_id, kind, amount, month, on_date, method, note, created_at").order("on_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b)),
    newTable<CashMove>((a, b) => sb.from("cash_moves").select("id, kind, title, amount, method, to_method, moved_at, created_at").order("moved_at", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b)),
  ]);

  const c = num<Client>(clients, ["monthly_fee"]);
  const t = num<Task>(tasks, ["price", "hours"]);
  const memberName = new Map((team ?? []).map((m) => [m.id, m.name]));
  const byTask = new Map(assigned.map((a) => [a.task_id, a]));
  for (const x of t) {
    const a = byTask.get(x.id);
    if (a) x.assignment = { member_id: a.member_id, name: memberName.get(a.member_id) ?? "موظف", brief: a.brief, show_client: a.show_client };
  }
  const k = num<Package>(packages, ["price"]);
  const p = num<Payment>(payments, ["amount"]);
  const tBy = byClient(t), pBy = byClient(p), kBy = byClient(k);
  const ledgers = new Map<string, Ledger>(c.map((cl) => [cl.id, clientLedger(tBy.get(cl.id) ?? [], pBy.get(cl.id) ?? [], kBy.get(cl.id) ?? [])]));

  const exp = num<Expense>(allExpenses, ["amount"]);
  const expenses = exp.filter((e) => e.paid !== false);
  // من له حساب في المنصة يظهر باسمه الحالي فيها
  const staff = num<Staff>(staffRows, ["salary"]).map((s) => ({ ...s, name: (s.member_id && memberName.get(s.member_id)) || s.name }));
  const slips = num<Payslip>(payslips, ["base", "bonus", "deduction", "advance"]);
  const ent = num<StaffEntry>(entries, ["amount"]);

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
    expenses,
    bills: exp.filter((e) => e.paid === false).reverse(),
    costs: [...expenses, ...salaryCosts(staff, slips, ent)],
    staff,
    payslips: slips,
    entries: ent,
    moves: num<CashMove>(moves, ["amount"]),
    appointments,
    ledgers,
    team,
    hub,
    acc,
  };
}

export const getData = cache(loadData);
