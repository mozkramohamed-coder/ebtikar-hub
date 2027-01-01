import { ENTRY_LABELS, METHODS, MOVE_LABELS, SALARY_CATEGORY } from "./constants";
import { addMonths, fmtMonth, monthOf, round2 } from "./format";
import type { CashMove, Expense, Method, Payment, Payslip, Staff, StaffEntry } from "./types";

/**
 * كل حسابات المال في مكان واحد. القاعدة بسيطة: المبلغ يُحسب يوم دخل أو خرج فعلًا.
 * - دخل: دفعات العملاء + الدخل الآخر.
 * - خرج: المصروفات المدفوعة + الرواتب المصروفة (الصافي) + السلف (يوم صرفها، ثم تُخصم من الراتب فلا تُحسب مرتين).
 * - السحب لنفسك والإضافة والتحويل والتصحيح تغيّر الخزنة ولا تغيّر الربح.
 */
export interface Books {
  payments: Payment[];
  /** المدفوع فقط */
  expenses: Expense[];
  staff: Staff[];
  payslips: Payslip[];
  entries: StaffEntry[];
  moves: CashMove[];
}

const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));

/** ما يُسلَّم للموظف فعلًا */
export const netOf = (p: Pick<Payslip, "base" | "bonus" | "deduction" | "advance">) => round2(p.base + p.bonus - p.deduction - p.advance);

/** الرواتب والسلف بصيغة المصروف، لتدخل التقارير والرسوم بلا معاملة خاصة */
export function salaryCosts(staff: Staff[], payslips: Payslip[], entries: StaffEntry[]): Expense[] {
  const name = new Map(staff.map((s) => [s.id, s.name]));
  const base = { category: SALARY_CATEGORY, monthly: false, paid: true };
  return [
    ...payslips.filter((p) => netOf(p) > 0).map((p) => ({ ...base, id: p.id, title: `مرتب ${name.get(p.staff_id) ?? "موظف"} عن ${fmtMonth(p.month)}`, amount: netOf(p), spent_at: p.paid_at, created_at: p.created_at, method: p.method })),
    ...entries.filter((e) => e.kind === "advance").map((e) => ({ ...base, id: e.id, title: `سلفة ${name.get(e.staff_id) ?? "موظف"}`, amount: e.amount, spent_at: e.on_date, created_at: e.created_at, method: e.method })),
  ];
}

/** ما على كل موظف من سلف لم تُخصم بعد */
export function owedAdvances(payslips: Payslip[], entries: StaffEntry[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of entries) if (e.kind === "advance") m.set(e.staff_id, round2((m.get(e.staff_id) ?? 0) + e.amount));
  for (const p of payslips) if (p.advance) m.set(p.staff_id, round2((m.get(p.staff_id) ?? 0) - p.advance));
  return m;
}

export interface PayrollRow {
  staff: Staff;
  month: string;
  base: number;
  bonus: number;
  deduction: number;
  /** ما يُخصم من السلف في هذا الشهر */
  advance: number;
  net: number;
  /** السلف القائمة على الموظف الآن */
  owed: number;
  slip: Payslip | null;
}

/** كشف مرتبات شهر: من بدأ العمل قبله أو فيه، ومن صُرف له فيه حتى لو توقف بعدها */
export function payroll(b: Pick<Books, "staff" | "payslips" | "entries">, month: string): PayrollRow[] {
  const slips = new Map(b.payslips.filter((p) => p.month === month).map((p) => [p.staff_id, p]));
  const owed = owedAdvances(b.payslips, b.entries);
  const of = (id: string, kind: StaffEntry["kind"]) => sum(b.entries.filter((e) => e.staff_id === id && e.kind === kind && e.month === month).map((e) => e.amount));
  return b.staff
    .filter((s) => slips.has(s.id) || (s.active && monthOf(s.started_on) <= month))
    .map((staff) => {
      const slip = slips.get(staff.id) ?? null;
      const o = Math.max(0, owed.get(staff.id) ?? 0);
      if (slip) return { staff, month, base: slip.base, bonus: slip.bonus, deduction: slip.deduction, advance: slip.advance, net: netOf(slip), owed: o, slip };
      const bonus = of(staff.id, "bonus");
      // الخصم لا يجعل الراتب سالبًا
      const deduction = Math.min(of(staff.id, "deduction"), round2(staff.salary + bonus));
      const advance = Math.min(o, round2(staff.salary + bonus - deduction));
      return { staff, month, base: staff.salary, bonus, deduction, advance, net: round2(staff.salary + bonus - deduction - advance), owed: o, slip: null };
    });
}

/** أيام آخر الشهر التي يبدأ فيها التذكير بمرتباته */
const REMIND_FROM = 25;

/** مرتبات حان صرفها: الشهر الماضي إن بقي منه شيء، ثم الشهر الجاري في أيامه الأخيرة */
export function payrollDue(b: Pick<Books, "staff" | "payslips" | "entries">, today: string): { month: string; rows: PayrollRow[]; total: number } | null {
  const ym = monthOf(today);
  const last = addMonths(ym, -1);
  for (const month of Number(today.slice(8)) >= REMIND_FROM ? [last, ym] : [last]) {
    const rows = payroll(b, month).filter((r) => !r.slip);
    if (rows.length) return { month, rows, total: sum(rows.map((r) => r.net)) };
  }
  return null;
}

export type JournalKind = "payment" | "income" | "expense" | "salary" | "advance" | "draw" | "deposit" | "transfer" | "adjust";
export interface JournalRow {
  id: string;
  kind: JournalKind;
  date: string;
  title: string;
  note: string | null;
  /** موجب: دخل الخزنة. سالب: خرج منها. التحويل بقيمته وهو لا يغيّر الإجمالي */
  amount: number;
  method: Method;
  to: Method | null;
  created_at: string;
}

/** كل حركة مال، الأحدث أولًا */
export function journal(b: Books, clientName: (id: string) => string): JournalRow[] {
  const name = new Map(b.staff.map((s) => [s.id, s.name]));
  const rows: JournalRow[] = [
    ...b.payments.map((p) => ({ id: p.id, kind: "payment" as const, date: p.paid_at, title: clientName(p.client_id) || "عميل", note: p.note, amount: p.amount, method: p.method, to: null, created_at: p.created_at })),
    ...b.expenses.map((e) => ({ id: e.id, kind: "expense" as const, date: e.spent_at, title: e.title, note: e.category, amount: -e.amount, method: e.method ?? "cash", to: null, created_at: e.created_at })),
    ...b.payslips.filter((p) => netOf(p) > 0).map((p) => ({ id: p.id, kind: "salary" as const, date: p.paid_at, title: name.get(p.staff_id) ?? "موظف", note: `عن ${fmtMonth(p.month)}`, amount: -netOf(p), method: p.method, to: null, created_at: p.created_at })),
    ...b.entries.filter((e) => e.kind === "advance").map((e) => ({ id: e.id, kind: "advance" as const, date: e.on_date, title: name.get(e.staff_id) ?? "موظف", note: e.note, amount: -e.amount, method: e.method, to: null, created_at: e.created_at })),
    // تصحيح بصفر مجرد علامة على أن الأرصدة رُوجعت
    ...b.moves.filter((m) => m.amount !== 0).map((m) => ({ id: m.id, kind: m.kind, date: m.moved_at, title: m.title || MOVE_LABELS[m.kind], note: null, amount: m.kind === "draw" ? -m.amount : m.amount, method: m.method, to: m.to_method, created_at: m.created_at })),
  ];
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
}

export const JOURNAL_LABELS: Record<JournalKind, string> = { payment: "دفعة من عميل", expense: "مصروف", salary: "مرتب", advance: ENTRY_LABELS.advance, ...MOVE_LABELS };

/** ما يجب أن يكون معك الآن في كل مكان، من كل الحركات */
export function balances(b: Books): Record<Method, number> {
  const out = Object.fromEntries(METHODS.map((m) => [m, 0])) as Record<Method, number>;
  for (const r of journal(b, () => "")) {
    if (r.to) {
      out[r.method] -= r.amount;
      out[r.to] += r.amount;
    } else out[r.method] += r.amount;
  }
  for (const m of METHODS) out[m] = round2(out[m]);
  return out;
}
/** الأرصدة لا معنى لها قبل أن يكتب صاحب النشاط ما معه مرة واحدة */
export const balancesReady = (moves: CashMove[]) => moves.some((m) => m.kind === "adjust");

export interface Totals {
  clients: number;
  other: number;
  income: number;
  expenses: number;
  salaries: number;
  costs: number;
  profit: number;
  draws: number;
  deposits: number;
}

/** نتيجة فترة: الدخل والخرج وصافي الربح */
export function totals(b: Books, when: (date: string) => boolean): Totals {
  const clients = sum(b.payments.filter((p) => when(p.paid_at)).map((p) => p.amount));
  const moves = (k: CashMove["kind"]) => sum(b.moves.filter((m) => m.kind === k && when(m.moved_at)).map((m) => m.amount));
  const other = moves("income");
  const expenses = sum(b.expenses.filter((e) => when(e.spent_at)).map((e) => e.amount));
  const salaries = sum([...b.payslips.filter((p) => when(p.paid_at)).map(netOf), ...b.entries.filter((e) => e.kind === "advance" && when(e.on_date)).map((e) => e.amount)]);
  const income = sum([clients, other]);
  const costs = sum([expenses, salaries]);
  return { clients, other, income, expenses, salaries, costs, profit: round2(income - costs), draws: moves("draw"), deposits: moves("deposit") };
}

/** الشهور التي فيها أي حركة مال، مع الشهر الجاري، الأحدث أولًا */
export function bookMonths(b: Books, today: string): string[] {
  const s = new Set([monthOf(today), ...b.payments.map((p) => monthOf(p.paid_at)), ...b.expenses.map((e) => monthOf(e.spent_at)), ...b.payslips.map((p) => monthOf(p.paid_at)), ...b.entries.filter((e) => e.kind === "advance").map((e) => monthOf(e.on_date)), ...b.moves.map((m) => monthOf(m.moved_at))]);
  return [...s].sort().reverse();
}
