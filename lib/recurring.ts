import { addMonths, fmtMonth, monthEnd, monthOf, toCairoDate } from "./format";
import { normAr } from "./search";
import type { Client, Expense, Package } from "./types";

/** العملاء الشهريون النشطون الذين لم تُنشأ لهم باقة هذا الشهر بعد */
export function dueSubscriptions(clients: Client[], packages: Package[], today: string): Client[] {
  const ym = monthOf(today);
  const billed = new Set(packages.filter((k) => monthOf(toCairoDate(k.created_at)) === ym).map((k) => k.client_id));
  return clients.filter((c) => !c.archived && c.billing_type === "monthly" && (c.monthly_fee ?? 0) > 0 && !billed.has(c.id));
}

export const subscriptionName = (today: string) => `اشتراك ${fmtMonth(monthOf(today))}`;

/** المصروفات الثابتة المسجلة الشهر الماضي ولم تُسجَّل هذا الشهر، بتاريخ اليوم نفسه من هذا الشهر (وليس في المستقبل) */
type Fixed = Pick<Expense, "title" | "category" | "amount" | "monthly" | "spent_at" | "method">;
export function missingFixed(expenses: Expense[], today: string): Fixed[] {
  const ym = monthOf(today);
  const prev = addMonths(ym, -1);
  const have = new Set(expenses.filter((e) => monthOf(e.spent_at) === ym).map((e) => normAr(e.title)));
  const out = new Map<string, Fixed>();
  for (const e of expenses) {
    const k = normAr(e.title);
    if (!e.monthly || monthOf(e.spent_at) !== prev || have.has(k) || out.has(k)) continue;
    const same = `${ym}-${e.spent_at.slice(8)}`;
    const end = monthEnd(ym);
    const date = same > end ? end : same;
    out.set(k, { title: e.title, category: e.category, amount: e.amount, monthly: true, spent_at: date > today ? today : date, ...(e.method && { method: e.method }) });
  }
  return [...out.values()];
}

/** هل اليوم هو يوم الدفع؟ يوم ٣١ في شهر أقصر يصبح آخر يوم فيه */
export function isPayDay(payDay: number | null | undefined, today: string): boolean {
  if (!payDay) return false;
  const last = Number(monthEnd(monthOf(today)).slice(8));
  return Math.min(payDay, last) === Number(today.slice(8));
}
