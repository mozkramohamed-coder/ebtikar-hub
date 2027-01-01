import { addDays, diffDays, fmtDate, fmtWeekday } from "./format";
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
