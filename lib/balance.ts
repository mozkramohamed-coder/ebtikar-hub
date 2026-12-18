import { round2 } from "./format";
import type { Package, Payment, Task } from "./types";

/** مفتاح الباقة داخل خرائط الدفع (الباقة تُحسب بندًا واحدًا) */
export const PKG_PREFIX = "pkg:";

export interface Ledger {
  /** إجمالي قيمة الشغل (المهام خارج الباقات + الباقات) */
  total: number;
  /** إجمالي المدفوع */
  paid: number;
  /** المتبقي على العميل (لا يقل عن صفر) */
  remaining: number;
  /** رصيد مقدّم زائد عن الشغل */
  advance: number;
  /** total - paid (سالب = رصيد مقدّم) */
  balance: number;
  /** المدفوع لكل بند (id المهمة أو pkg:id) */
  taskPaid: Map<string, number>;
  /** المتبقي لكل بند */
  taskRemaining: Map<string, number>;
}

interface Item {
  key: string;
  price: number;
  created: string;
}

/**
 * توزيع دفعات العميل على بنوده:
 * ١) الدفعة المربوطة ببند تُخصم منه أولًا (والزائد يذهب للرصيد العام).
 * ٢) الدفعات العامة تُوزَّع على البنود الأقدم أولًا.
 * ٣) ما يتبقى بعد ذلك رصيد مقدّم.
 */
export function clientLedger(tasks: Task[], payments: Payment[], packages: Package[]): Ledger {
  const items: Item[] = [
    ...tasks.filter((t) => !t.package_id).map((t) => ({ key: t.id, price: Number(t.price) || 0, created: t.created_at })),
    ...packages.map((k) => ({ key: `${PKG_PREFIX}${k.id}`, price: Number(k.price) || 0, created: k.created_at })),
  ].sort((a, b) => a.created.localeCompare(b.created));

  const paidMap = new Map<string, number>(items.map((i) => [i.key, 0]));
  const priceOf = new Map(items.map((i) => [i.key, i.price]));
  let pool = 0;

  for (const p of payments) {
    const amount = Number(p.amount) || 0;
    const key = p.task_id && priceOf.has(p.task_id) ? p.task_id : p.package_id && priceOf.has(`${PKG_PREFIX}${p.package_id}`) ? `${PKG_PREFIX}${p.package_id}` : null;
    if (!key) {
      pool += amount;
      continue;
    }
    const room = Math.max(0, priceOf.get(key)! - paidMap.get(key)!);
    const used = Math.min(room, amount);
    paidMap.set(key, round2(paidMap.get(key)! + used));
    pool += amount - used;
  }

  for (const i of items) {
    if (pool <= 0) break;
    const room = Math.max(0, i.price - paidMap.get(i.key)!);
    const used = Math.min(room, pool);
    paidMap.set(i.key, round2(paidMap.get(i.key)! + used));
    pool = round2(pool - used);
  }

  const total = round2(items.reduce((s, i) => s + i.price, 0));
  const paid = round2(payments.reduce((s, p) => s + (Number(p.amount) || 0), 0));
  const taskRemaining = new Map(items.map((i) => [i.key, round2(Math.max(0, i.price - paidMap.get(i.key)!))]));
  const remaining = round2([...taskRemaining.values()].reduce((a, b) => a + b, 0));
  return { total, paid, remaining, advance: round2(Math.max(0, pool)), balance: round2(total - paid), taskPaid: paidMap, taskRemaining };
}
