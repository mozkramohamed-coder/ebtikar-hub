import type { EntryKind, Method, MoveKind, TaskStatus, Task } from "./types";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "لم يبدأ",
  doing: "قيد التنفيذ",
  review: "قيد المراجعة",
  done: "تم التسليم",
};

/** لون الشارة لكل حالة (أصناف Tailwind من الثيم) */
export const STATUS_COLORS: Record<TaskStatus, string> = {
  todo: "bg-surface-2 text-ink-2",
  doing: "bg-b-50 text-b-700",
  review: "bg-warn-bg text-warn-ink",
  done: "bg-ok-bg text-ok-ink",
};

export const STATUS_ORDER: TaskStatus[] = ["todo", "doing", "review", "done"];

export const METHOD_LABELS: Record<Method, string> = {
  cash: "نقدًا",
  vodafone: "فودافون كاش",
  instapay: "إنستاباي",
  bank: "تحويل بنكي",
};

export const METHODS = Object.keys(METHOD_LABELS) as Method[];

/** أسماء أماكن المال في الخزنة */
export const WALLET_LABELS: Record<Method, string> = { cash: "نقدًا", vodafone: "فودافون كاش", instapay: "إنستاباي", bank: "البنك" };

export const ENTRY_LABELS: Record<EntryKind, string> = { advance: "سلفة", bonus: "مكافأة", deduction: "خصم" };

export const MOVE_LABELS: Record<MoveKind, string> = { income: "دخل آخر", draw: "سحب لنفسك", deposit: "إضافة مال", transfer: "تحويل بين حساباتك", adjust: "تصحيح الرصيد" };

export const TYPE_LABELS: Record<string, string> = {
  design: "تصميم",
  photo: "تصوير",
  video: "مونتاج",
  web: "مواقع",
  other: "أخرى",
  package: "باقة",
};

export const BASE_TYPES = ["design", "photo", "video", "web", "other"];

export const typeLabel = (t: string) => TYPE_LABELS[t] ?? t;

/** الأنواع الأساسية + أي نوع مخصص استُخدم من قبل */
export function allTypes(tasks: Pick<Task, "type">[]): string[] {
  const extra = [...new Set(tasks.map((t) => t.type))].filter((t) => !BASE_TYPES.includes(t));
  return [...BASE_TYPES, ...extra];
}

export const EXPENSE_CATEGORIES = ["إيجار ومرافق", "برامج واشتراكات", "إنترنت واتصالات", "معدات", "مواصلات", "إعلانات", "مستقلون وموردون", "ضرائب ورسوم", "أخرى"]
/** تصنيف المرتبات في التقارير؛ يُحسب من كشوف الرواتب ولا يُكتب يدويًا */
export const SALARY_CATEGORY = "مرتبات";
