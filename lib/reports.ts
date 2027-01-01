import type { Data } from "./data";
import { clientLedger, PKG_PREFIX } from "./balance";
import { SALARY_CATEGORY } from "./constants";
import { addDays, addMonths, diffDays, fmtMonth, fmtMonthShort, monthEnd, monthOf, shiftMonths, toCairoDate, validDate } from "./format";
import type { Client, Method, Package, Payment, Task, TaskType } from "./types";

export const PERIODS = ["this_month", "last_month", "last_3", "this_year", "all", "custom"] as const;
export type Period = (typeof PERIODS)[number];

export interface ReportParams {
  type: "all" | "client";
  client?: string;
  period: Period;
  from?: string;
  to?: string;
  view: "both" | "work" | "money";
}

/** يقرأ الرابط ويصلح غير المنطقي: تاريخ غير موجود يُتجاهل، و«من» بعد «إلى» يُبدَّلان */
export function parseParams(sp: Record<string, string | string[] | undefined>): ReportParams {
  const g = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const period = PERIODS.includes(g("period") as Period) ? (g("period") as Period) : "this_month";
  const view = g("view") === "work" || g("view") === "money" ? (g("view") as "work" | "money") : "both";
  const client = g("client") || undefined;
  let from = validDate(g("from")) ? g("from") : undefined;
  let to = validDate(g("to")) ? g("to") : undefined;
  if (from && to && from > to) [from, to] = [to, from];
  return { type: client ? "client" : "all", client, period, from, to, view };
}

export function resolveRange(p: ReportParams, today: string): { from: string | null; to: string | null; label: string } {
  const ym = monthOf(today);
  switch (p.period) {
    case "this_month":
      return { from: `${ym}-01`, to: monthEnd(ym), label: "هذا الشهر" };
    case "last_month": {
      const lm = addMonths(ym, -1);
      return { from: `${lm}-01`, to: monthEnd(lm), label: "الشهر الماضي" };
    }
    case "last_3":
      return { from: `${addMonths(ym, -2)}-01`, to: monthEnd(ym), label: "آخر ٣ أشهر" };
    case "this_year":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31`, label: "هذا العام" };
    case "custom":
      return { from: p.from ?? null, to: p.to ?? null, label: "فترة مخصصة" };
    default:
      return { from: null, to: null, label: "كل الفترات" };
  }
}

/**
 * الفترة المقابلة للمقارنة. الفترة الجارية تُقارن بالأيام نفسها فقط (١–٢١ ديسمبر مع ١–٢١ نوفمبر)،
 * وإلا بدا كل شهر جارٍ أسوأ من الذي قبله.
 */
export function previousRange(p: ReportParams, today: string): { from: string; to: string; note: string } | null {
  const r = resolveRange(p, today);
  if (!r.from || !r.to) return null;
  const to = r.to > today ? today : r.to;
  if (to < r.from) return null;
  switch (p.period) {
    case "this_month":
      return { from: shiftMonths(r.from, -1), to: shiftMonths(to, -1), note: "عن الأيام نفسها من الشهر الماضي" };
    case "last_month": {
      const m = addMonths(monthOf(r.from), -1);
      return { from: `${m}-01`, to: monthEnd(m), note: "عن الشهر الذي قبله" };
    }
    case "last_3":
      return { from: shiftMonths(r.from, -3), to: shiftMonths(to, -3), note: "عن ٣ أشهر قبلها" };
    case "this_year":
      return { from: shiftMonths(r.from, -12), to: shiftMonths(to, -12), note: "عن الفترة نفسها من العام الماضي" };
    default: {
      const days = diffDays(to, r.from) + 1;
      return { from: addDays(r.from, -days), to: addDays(r.from, -1), note: "عن المدة نفسها قبلها" };
    }
  }
}

type Range = { from: string | null; to: string | null };
const inRange = (d: string, r: Range) => (!r.from || d >= r.from) && (!r.to || d <= r.to);
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

export interface StatementLine {
  date: string;
  kind: "task" | "payment";
  desc: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface MonthRow {
  month: string;
  label: string;
  fullLabel: string;
  newCount: number;
  newValue: number;
  deliveredCount: number;
  delivered: number;
  collected: number;
  /** دخل من غير العملاء */
  other: number;
  expenses: number;
  net: number;
  /** الشهر الحالي (لسه ماخلصش) */
  partial: boolean;
}

/** نوع وهمي للباكدجات في تقسيم "حسب النوع" */
export const PACKAGE_TYPE = "package";

export function buildReport(d: Data, params: ReportParams) {
  // عميل محذوف أو رابط قديم: نعرض التقرير الإجمالي بدل صفحة فارغة
  const p: ReportParams = params.type === "client" && !d.clientMap.has(params.client!) ? { ...params, type: "all", client: undefined } : params;
  const range = resolveRange(p, d.today);
  const prevRange = previousRange(p, d.today);
  const clients: Client[] = p.type === "client" ? d.clients.filter((c) => c.id === p.client) : d.clients;
  const ids = new Set(clients.map((c) => c.id));
  const tasks = d.tasks.filter((t) => ids.has(t.client_id));
  const payments = d.payments.filter((x) => ids.has(x.client_id));
  const packages = d.packages.filter((k) => ids.has(k.client_id));
  const created = (t: Task) => toCairoDate(t.created_at);
  const completed = (t: Task) => (t.completed_at ? toCairoDate(t.completed_at) : null);

  const newTasks = tasks.filter((t) => inRange(created(t), range));
  const deliveredTasks = tasks.filter((t) => t.status === "done" && completed(t) && inRange(completed(t)!, range));

  // قيمة الشغل: التاسكات العادية بسعرها، والباكدج بسعره كبند واحد (تاسكاته الداخلية مالهاش قيمة لوحدها)
  // كده أرقام الشغل بتمشي مع حسبة الفلوس والأرصدة بالظبط
  const workItems = [
    ...tasks
      .filter((t) => !t.package_id)
      .map((t) => ({ client_id: t.client_id, type: t.type, price: t.price, created: created(t), completed: t.status === "done" ? completed(t) : null })),
    ...packages.map((k) => ({
      client_id: k.client_id,
      type: PACKAGE_TYPE,
      price: k.price,
      created: toCairoDate(k.created_at),
      completed: k.status === "done" && k.completed_at ? toCairoDate(k.completed_at) : null,
    })),
  ];
  const newWork = workItems.filter((w) => inRange(w.created, range));
  const deliveredWork = workItems.filter((w) => w.completed && inRange(w.completed, range));
  const periodPayments = payments.filter((x) => inRange(x.paid_at, range)).sort((a, b) => b.paid_at.localeCompare(a.paid_at));

  // المصروفات على مستوى العمل كله، فلا تُنسب لعميل بعينه
  const expenses = p.type === "all" ? d.costs : [];
  const other = p.type === "all" ? d.moves.filter((m) => m.kind === "income") : [];
  const periodExpenses = expenses.filter((e) => inRange(e.spent_at, range));
  const spent = sum(periodExpenses.map((e) => e.amount));
  const collected = sum(periodPayments.map((x) => x.amount));
  const otherIncome = sum(other.filter((m) => inRange(m.moved_at, range)).map((m) => m.amount));
  const previous = prevRange && {
    note: prevRange.note,
    collected: sum(payments.filter((x) => inRange(x.paid_at, prevRange)).map((x) => x.amount)),
    expenses: sum(expenses.filter((x) => inRange(x.spent_at, prevRange)).map((x) => x.amount)),
    other: sum(other.filter((m) => inRange(m.moved_at, prevRange)).map((m) => m.amount)),
    delivered: sum(workItems.filter((w) => w.completed && inRange(w.completed, prevRange)).map((w) => w.price)),
  };

  // قيمة الساعة: من المهام المسلَّمة التي سُجّلت ساعاتها ولها سعر مستقل
  const timed = deliveredTasks.filter((t) => t.hours > 0 && t.price > 0 && !t.package_id);
  const hours = sum(timed.map((t) => t.hours));
  const hourly = { hours, tasks: timed.length, rate: hours ? sum([sum(timed.map((t) => t.price)) / hours]) : 0 };

  // أعمار المستحقات الآن: كم مضى على تسليم ما لم يُدفع
  const aging = { d30: 0, d60: 0, d90: 0, older: 0, open: 0 };
  const age = (amount: number, done: string | null) => {
    if (amount <= 0) return;
    const n = done ? diffDays(d.today, done) : null;
    aging[n === null ? "open" : n <= 30 ? "d30" : n <= 60 ? "d60" : n <= 90 ? "d90" : "older"] += amount;
  };
  for (const t of tasks) if (!t.package_id) age(d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0, t.status === "done" ? (completed(t) ?? created(t)) : null);
  for (const k of packages) age(d.ledgers.get(k.client_id)?.taskRemaining.get(`${PKG_PREFIX}${k.id}`) ?? 0, k.status === "done" ? toCairoDate(k.completed_at ?? k.created_at) : null);

  const deliveredUnpaid = aging.d30 + aging.d60 + aging.d90 + aging.older;

  const upTo = range.to;
  const totalWork = sum([
    ...tasks.filter((t) => !upTo || created(t) <= upTo).map((t) => (t.package_id ? 0 : t.price)),
    ...packages.filter((k) => !upTo || toCairoDate(k.created_at) <= upTo).map((k) => k.price),
  ]);
  const totalPaid = sum(payments.filter((x) => !upTo || x.paid_at <= upTo).map((x) => x.amount));

  const cur = monthOf(d.today);
  const monthStats = (m: string): MonthRow => {
    const inM = sum(payments.filter((x) => monthOf(x.paid_at) === m).map((x) => x.amount));
    const otherM = sum(other.filter((x) => monthOf(x.moved_at) === m).map((x) => x.amount));
    const outM = sum(expenses.filter((x) => monthOf(x.spent_at) === m).map((x) => x.amount));
    return {
      month: m,
      label: fmtMonthShort(m),
      fullLabel: fmtMonth(m),
      newCount: tasks.filter((t) => monthOf(created(t)) === m).length,
      newValue: sum(workItems.filter((w) => monthOf(w.created) === m).map((w) => w.price)),
      deliveredCount: tasks.filter((t) => t.status === "done" && completed(t) && monthOf(completed(t)!) === m).length,
      delivered: sum(workItems.filter((w) => w.completed && monthOf(w.completed) === m).map((w) => w.price)),
      collected: inM,
      expenses: outM,
      other: otherM,
      net: sum([inM, otherM, -outM]),
      partial: m === cur,
    };
  };

  // شهور الفترة: من أول شهر فيه نشاط لحد الشهر الحالي (من غير شهور في المستقبل)
  const activity = [...tasks.map((t) => monthOf(created(t))), ...packages.map((k) => monthOf(toCairoDate(k.created_at))), ...payments.map((x) => monthOf(x.paid_at)), ...expenses.map((x) => monthOf(x.spent_at)), ...other.map((x) => monthOf(x.moved_at))].sort();
  const firstActive = activity[0] ?? cur;
  const startM = range.from && monthOf(range.from) > firstActive ? monthOf(range.from) : firstActive;
  const endM = range.to && monthOf(range.to) < cur ? monthOf(range.to) : cur;
  const monthly: MonthRow[] = [];
  for (let m = startM; m <= endM && monthly.length < 240; m = addMonths(m, 1)) monthly.push(monthStats(m));

  // المتوسط على الشهور الكاملة بس؛ الشهر الحالي لسه ماخلصش فكان هيقلل المتوسط
  const complete = monthly.filter((m) => !m.partial);
  const avgBase = complete.length > 0 ? complete : monthly;
  const n = avgBase.length;
  const best = [...avgBase].sort((a, b) => b.collected - a.collected)[0] ?? null;
  const average = {
    months: n,
    excludedCurrent: complete.length > 0 && complete.length < monthly.length,
    onlyPartial: complete.length === 0 && monthly.length > 0,
    from: avgBase[0]?.month ?? null,
    to: avgBase[n - 1]?.month ?? null,
    collected: n ? sum([sum(avgBase.map((m) => m.collected)) / n]) : 0,
    delivered: n ? sum([sum(avgBase.map((m) => m.delivered)) / n]) : 0,
    newValue: n ? sum([sum(avgBase.map((m) => m.newValue)) / n]) : 0,
    tasksDelivered: n ? Math.round((avgBase.reduce((s, m) => s + m.deliveredCount, 0) / n) * 10) / 10 : 0,
    bestMonth: best && best.collected > 0 ? best : null,
  };

  // الرسم: شهور الفترة لو أكتر من شهر (آخر 12)، وإلا آخر ٦ أشهر
  const chart = monthly.length >= 2 ? monthly.slice(-12) : Array.from({ length: 6 }, (_, i) => monthStats(addMonths(cur, i - 5)));

  const byType = [...new Set(deliveredWork.map((w) => w.type))]
    .map((type: TaskType) => {
      const ws = deliveredWork.filter((w) => w.type === type);
      return { type, count: ws.length, value: sum(ws.map((w) => w.price)) };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.value - a.value);
  const byCategory = [...new Set(periodExpenses.map((e) => e.category || "أخرى"))]
    .map((label) => ({ label, value: sum(periodExpenses.filter((e) => (e.category || "أخرى") === label).map((e) => e.amount)) }))
    .sort((a, b) => b.value - a.value);
  const byMethod = (["cash", "vodafone", "instapay", "bank"] as Method[])
    .map((method) => ({ method, value: sum(periodPayments.filter((x) => x.method === method).map((x) => x.amount)) }))
    .filter((x) => x.value > 0);

  const rows = clients
    .map((c) => ({
      client: c,
      newCount: newTasks.filter((t) => t.client_id === c.id).length,
      delivered: sum(deliveredWork.filter((w) => w.client_id === c.id).map((w) => w.price)),
      collected: sum(periodPayments.filter((x) => x.client_id === c.id).map((x) => x.amount)),
      balance: d.ledgers.get(c.id)?.balance ?? 0,
    }))
    // المؤرشفين مايظهروش إلا لو ليهم حركة في الفترة أو فلوس لسه
    .filter((x) => !x.client.archived || x.newCount || x.delivered || x.collected || x.balance)
    .sort((a, b) => b.collected - a.collected || b.delivered - a.delivered);

  let statement: { opening: number; lines: StatementLine[]; closing: number } | null = null;
  let clientTasks: { task: Task; paid: number; remaining: number }[] = [];
  let clientPackages: { pkg: Package; paid: number; remaining: number; tasks: Task[] }[] = [];
  if (p.type === "client" && clients[0]) {
    const l = clientLedger(tasks, payments, packages);
    const events = [
      ...tasks.map((t) => ({ date: created(t), kind: "task" as const, desc: `مهمة: ${t.title}${t.package_id ? " (ضمن باقة)" : ""}`, debit: t.package_id ? 0 : t.price, credit: 0, order: 0 })),
      ...packages.map((k) => ({ date: toCairoDate(k.created_at), kind: "task" as const, desc: `باقة: ${k.name}`, debit: k.price, credit: 0, order: 0 })),
      ...payments.map((x: Payment) => ({
        date: x.paid_at,
        kind: "payment" as const,
        desc: `دفعة${x.task_id ? ` (${tasks.find((t) => t.id === x.task_id)?.title ?? "مهمة"})` : x.package_id ? ` (باقة: ${packages.find((k) => k.id === x.package_id)?.name ?? ""})` : " عامة"}`,
        debit: 0,
        credit: x.amount,
        order: 1,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    const opening = sum(events.filter((e) => range.from && e.date < range.from).map((e) => e.debit - e.credit));
    let bal = opening;
    const lines = events
      .filter((e) => inRange(e.date, range))
      .map((e) => {
        bal = Math.round((bal + e.debit - e.credit) * 100) / 100;
        return { date: e.date, kind: e.kind, desc: e.desc, debit: e.debit, credit: e.credit, balance: bal };
      });
    statement = { opening, lines, closing: bal };
    clientPackages = packages.map((k) => ({
      pkg: k,
      paid: l.taskPaid.get(`${PKG_PREFIX}${k.id}`) ?? 0,
      remaining: l.taskRemaining.get(`${PKG_PREFIX}${k.id}`) ?? 0,
      tasks: tasks.filter((t) => t.package_id === k.id),
    }));
    clientTasks = [...tasks]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((t) => ({ task: t, paid: l.taskPaid.get(t.id) ?? 0, remaining: l.taskRemaining.get(t.id) ?? 0 }));
  }

  return {
    params: p,
    range,
    previous,
    aging: { ...aging, total: sum([deliveredUnpaid, aging.open]) },
    hourly,
    periodExpenses,
    clients,
    work: {
      newCount: newTasks.length,
      newValue: sum(newWork.map((w) => w.price)),
      deliveredCount: deliveredTasks.length,
      deliveredValue: sum(deliveredWork.map((w) => w.price)),
      openCount: tasks.filter((t) => t.status !== "done").length,
      deliveredUnpaid: sum([deliveredUnpaid]),
    },
    money: {
      collected,
      expenses: spent,
      other: otherIncome,
      salaries: sum(periodExpenses.filter((e) => e.category === SALARY_CATEGORY).map((e) => e.amount)),
      net: sum([collected, otherIncome, -spent]),
      totalWork,
      totalPaid,
      balance: Math.round((totalWork - totalPaid) * 100) / 100,
    },
    chart,
    monthly,
    average,
    byType,
    byMethod,
    byCategory,
    rows,
    statement,
    clientTasks,
    clientPackages,
    periodPayments,
  };
}

export type Report = ReturnType<typeof buildReport>;
