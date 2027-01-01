import { addDays, diffDays, fmtDate, fmtTime, fmtWeekday, toCairoDate } from "./format";
import type { Task } from "./types";

export interface TaskGroup {
  key: string;
  items: Task[];
  title?: string;
  tone?: string;
  note?: string;
  /** يوم واحد محدد؛ يُملأ به موعد المهمة الجديدة */
  date?: string;
  client?: string;
}

const RANK = { doing: 0, review: 1, todo: 2, done: 3 };

/** سلّمها موظف وتنتظر اعتمادك */
export const waiting = (t: Task) => t.status === "review" && !!t.assignment;

/** بانتظار مراجعتك، متأخرة، اليوم، غدًا، باقي الأسبوع، لاحقًا، ثم بلا موعد. المجموعات الفارغة لا تظهر */
export function dayGroups(list: Task[], today: string): TaskGroup[] {
  const day = (i: number, label: string, tone?: string): TaskGroup => {
    const date = addDays(today, i);
    return { key: date, date, title: label, note: `${fmtWeekday(date)} ${fmtDate(date)}`, tone, items: [] };
  };
  const now = day(0, "اليوم", "text-warn-ink");
  const next = day(1, "غدًا");
  const week: TaskGroup = { key: "week", title: "خلال أسبوع", items: [] };
  const overdue: TaskGroup = { key: "overdue", title: "متأخرة", tone: "text-bad-ink", items: [] };
  const later: TaskGroup = { key: "later", title: "لاحقًا", items: [] };
  const review: TaskGroup = { key: "review", title: "بانتظار مراجعتك", tone: "text-b-700", note: "سلّمها فريقك. اعتمدها أو اطلب تعديلًا.", items: [] };
  const none: TaskGroup = { key: "none", title: "بلا موعد", note: "حدّد موعدًا للمهمة لنذكّرك بها قبل أن تتأخر.", items: [] };
  for (const t of list) {
    if (waiting(t)) review.items.push(t);
    else if (!t.due_date) none.items.push(t);
    else {
      const n = diffDays(t.due_date, today);
      (n < 0 ? overdue : n === 0 ? now : n === 1 ? next : n < 7 ? week : later).items.push(t);
    }
  }
  // بلا موعد يرتّبها: ما بدأ العمل عليه أولًا
  none.items = clientGroups(none.items).flatMap((g) => g.items);
  return [review, overdue, now, next, week, later, none].filter((g) => g.items.length);
}

/** كل عميل ومهامه: الأكثر مهامًا أولًا، وداخل العميل ما بدأ العمل عليه ثم الأقرب موعدًا */
export function clientGroups(list: Task[]): TaskGroup[] {
  const by = new Map<string, Task[]>();
  for (const t of list) {
    const g = by.get(t.client_id);
    if (g) g.push(t);
    else by.set(t.client_id, [t]);
  }
  return [...by]
    .map(([id, items]) => ({
      key: id,
      client: id,
      items: items.sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || RANK[a.status] - RANK[b.status] || a.title.localeCompare(b.title, "ar", { numeric: true })),
    }))
    .sort((a, b) => b.items.length - a.items.length || a.key.localeCompare(b.key));
}

/** ما يحتاجه تحديد المهام: يشمل ما لم يُعرض بعد في الصفحة، فلا يحمل إلا الضروري */
export interface Pickable {
  id: string;
  client: string;
  price: number;
  done?: true;
  /** ضمن باقة */
  pkg?: true;
  /** خلف «عرض المزيد» */
  unseen?: true;
  /** رقم دفعتها في batches */
  batch?: number;
}
export interface Batch {
  when: string;
  n: number;
}

/** ثلث ثانية: يسع أكبر دفعة (٣٠٠ مهمة بفارق ١ من الألف) حتى لو أخفت التصفية وسطها */
const BATCH_GAP = 300;

/**
 * المهام القابلة للتحديد، ومعها آخر ٣ دفعات أُضيفت مرة واحدة (من ملف أو قائمة).
 * الإضافة المجمّعة تسجّل مهام الدفعة بفارق جزء من الألف من الثانية، ولا يمكن ليد أن تضيف مهمتين بهذه السرعة.
 * أما المستوردة من نسخة إكسل فلها وقت واحد بالضبط في كل يوم، فلا تُحسب دفعة.
 */
export function pickables(list: Task[], shown: Set<string>, today: string): { items: Pickable[]; batches: Batch[] } {
  const at = new Map(list.map((t) => [t.id, Date.parse(t.created_at)]));
  const groups: Task[][] = [];
  let last = Infinity;
  for (const t of [...list].sort((a, b) => at.get(b.id)! - at.get(a.id)!)) {
    const ms = at.get(t.id)!;
    if (last - ms > 0 && last - ms <= BATCH_GAP) groups[groups.length - 1].push(t);
    else groups.push([t]);
    last = ms;
  }
  const top = groups.filter((g) => g.length > 1).slice(0, 3);
  const batch = new Map(top.flatMap((g, i) => g.map((t) => [t.id, i] as const)));
  return {
    items: list.map((t) => ({
      id: t.id,
      client: t.client_id,
      price: t.package_id ? 0 : t.price,
      ...(t.status === "done" && { done: true as const }),
      ...(t.package_id && { pkg: true as const }),
      ...(!shown.has(t.id) && { unseen: true as const }),
      ...(batch.has(t.id) && { batch: batch.get(t.id) }),
    })),
    batches: top.map((g) => {
      const day = toCairoDate(g[0].created_at);
      const n = diffDays(today, day);
      return { n: g.length, when: `${n === 0 ? "اليوم" : n === 1 ? "أمس" : fmtDate(day)} ${fmtTime(g[0].created_at)}` };
    }),
  };
}
