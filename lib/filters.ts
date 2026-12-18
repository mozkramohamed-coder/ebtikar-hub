import type { Data } from "./data";
import { PKG_PREFIX } from "./balance";
import { monthOf } from "./format";
import type { Package, Payment, Task, TaskStatus } from "./types";

type SP = Record<string, string | string[] | undefined>;
const one = (sp: SP, k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined)) || undefined;

// ---------- المهام ----------
export interface TaskFilter {
  status: string;
  type?: string;
  client?: string;
  pay: string;
  q?: string;
}

export function parseTaskFilter(sp: SP): TaskFilter {
  return { status: one(sp, "status") ?? "open", type: one(sp, "type"), client: one(sp, "client"), pay: one(sp, "pay") ?? "all", q: one(sp, "q")?.trim().slice(0, 80) };
}

/** نفس التصفية في صفحة المهام وفي التصدير، ليطابق الملف ما يظهر أمامك */
export function filterTasks(d: Data, f: TaskFilter): Task[] {
  return d.tasks
    .filter((t) => {
      if (f.status === "open" ? t.status === "done" : f.status !== "all" && t.status !== (f.status as TaskStatus)) return false;
      if (f.type && t.type !== f.type) return false;
      if (f.client && t.client_id !== f.client) return false;
      if (f.q) {
        const q = f.q.toLowerCase();
        const hay = `${t.title} ${d.clientMap.get(t.client_id)?.name ?? ""} ${t.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const rem = d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0;
      if (f.pay === "owes" && !(rem > 0)) return false;
      if (f.pay === "paid" && !(rem <= 0 && t.price > 0)) return false;
      return true;
    })
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.created_at.localeCompare(a.created_at));
}

export function taskFilterQuery(f: TaskFilter): string {
  const q = new URLSearchParams({ status: f.status, pay: f.pay });
  if (f.type) q.set("type", f.type);
  if (f.client) q.set("client", f.client);
  if (f.q) q.set("q", f.q);
  return q.toString();
}

// ---------- المالية ----------
export interface MoneyFilter {
  client?: string;
  month: string;
}

export function parseMoneyFilter(sp: SP): MoneyFilter {
  return { client: one(sp, "client"), month: one(sp, "month") ?? "all" };
}

export function moneyScope(d: Data, f: MoneyFilter) {
  const clients = d.clients.filter((c) => !f.client || c.id === f.client);
  const ids = new Set(clients.map((c) => c.id));
  const payments: Payment[] = d.payments.filter((p) => ids.has(p.client_id) && (f.month === "all" || monthOf(p.paid_at) === f.month));
  return { clients, ids, payments };
}

export function moneyFilterQuery(f: MoneyFilter): string {
  const q = new URLSearchParams({ month: f.month });
  if (f.client) q.set("client", f.client);
  return q.toString();
}

/** المستحق على كل مهمة وكل باقة (الباقة تُحسب بندًا واحدًا) */
export interface DueItem {
  id: string;
  client_id: string;
  title: string;
  kind: "task" | "package";
  status: TaskStatus;
  price: number;
  paid: number;
  remaining: number;
  due: string | null;
}

export function dueItems(d: Data, ids: Set<string>): DueItem[] {
  const out: DueItem[] = [];
  for (const t of d.tasks) {
    if (!ids.has(t.client_id) || t.package_id) continue;
    const l = d.ledgers.get(t.client_id);
    const remaining = l?.taskRemaining.get(t.id) ?? 0;
    if (remaining > 0) out.push({ id: t.id, client_id: t.client_id, title: t.title, kind: "task", status: t.status, price: t.price, paid: l?.taskPaid.get(t.id) ?? 0, remaining, due: t.due_date });
  }
  for (const k of d.packages as Package[]) {
    if (!ids.has(k.client_id)) continue;
    const l = d.ledgers.get(k.client_id);
    const key = `${PKG_PREFIX}${k.id}`;
    const remaining = l?.taskRemaining.get(key) ?? 0;
    if (remaining > 0)
      out.push({ id: key, client_id: k.client_id, title: `باقة: ${k.name}`, kind: "package", status: k.status === "done" ? "done" : "doing", price: k.price, paid: l?.taskPaid.get(key) ?? 0, remaining, due: null });
  }
  return out.sort((a, b) => Number(b.status === "done") - Number(a.status === "done") || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}
