import "server-only";
import ExcelJS from "exceljs";
import { MAX_SECTION_BODY, MAX_SECTION_TITLE, MAX_SECTIONS, type StrategySection } from "./strategy";
import { normDigits, normPhone, toLatinDigits } from "./validation";
import { normUrl } from "./work";
import { netOf } from "./accounts";
import { validDate, validMonth } from "./format";
import { ENTRY_LABELS, MOVE_LABELS } from "./constants";
import type { EntryKind, Method, MoveKind } from "./types";

/**
 * أوراق ملف النسخة الاحتياطية. التصدير بالأسماء الجديدة، والاستيراد يقبل أيضًا
 * أسماء ملف النسخة القديمة (aliases) لأن الأعمدة بنفس الترتيب.
 */
export const SHEETS = {
  clients: { name: "العملاء", aliases: [], headers: ["الاسم", "الهاتف", "المجال", "شهري", "ملاحظات", "نوع العميل", "يوم الدفع", "المسؤول", "البريد", "الموقع", "العنوان", "نبذة"] },
  tasks: { name: "المهام", aliases: ["الشغل"], headers: ["التاريخ", "العميل", "المهمة", "النوع", "الحالة", "الساعات", "السعر"] },
  payments: { name: "الدفعات", aliases: ["الفلوس"], headers: ["التاريخ", "العميل", "الطريقة", "المبلغ", "ملاحظة"] },
  packages: { name: "الباقات", aliases: ["الباكدجات"], headers: ["التاريخ", "العميل", "الباقة", "السعر"] },
  expenses: { name: "المصروفات", aliases: ["المصاريف"], headers: ["التاريخ", "المصروف", "التصنيف", "شهري؟", "المبلغ", "الطريقة", "الحالة"] },
  appointments: { name: "المواعيد", aliases: [], headers: ["الموعد", "العميل", "العنوان"] },
  staff: { name: "المرتبات", aliases: [], headers: ["الموظف", "الوظيفة", "الراتب", "بداية العمل", "الحالة"] },
  payslips: { name: "المرتبات المصروفة", aliases: [], headers: ["الموظف", "عن شهر", "الراتب", "مكافآت", "خصومات", "من السلف", "تاريخ الصرف", "الطريقة", "ملاحظة"] },
  entries: { name: "السلف والمكافآت", aliases: [], headers: ["الموظف", "النوع", "المبلغ", "في مرتب", "التاريخ", "الطريقة", "ملاحظة"] },
  moves: { name: "حركات الخزنة", aliases: [], headers: ["التاريخ", "النوع", "المبلغ", "المكان", "إلى", "البيان"] },
  strategies: { name: "الاستراتيجيات", aliases: [], headers: ["العميل", "القسم", "النص"] },
} as const satisfies Record<string, { name: string; aliases: string[]; headers: string[] }>;

export const STATUS_IN: Record<string, "todo" | "doing" | "review" | "done"> = {
  لسه: "todo",
  "لم يبدأ": "todo",
  شغال: "doing",
  "قيد التنفيذ": "doing",
  مراجعة: "review",
  "قيد المراجعة": "review",
  اتسلّم: "done",
  اتسلم: "done",
  "تم التسليم": "done",
};
export const TYPE_IN: Record<string, string> = { تصميم: "design", تصوير: "photo", مونتاج: "video", ويب: "web", مواقع: "web", أخرى: "other" };
export const STOPPED = "متوقف";
export const METHOD_IN: Record<string, Method> = {
  كاش: "cash",
  نقدًا: "cash",
  نقدا: "cash",
  "فودافون كاش": "vodafone",
  إنستاباي: "instapay",
  انستاباي: "instapay",
  بنك: "bank",
  "تحويل بنكي": "bank",
};

/** مفاتيح أنواع الحركات من أسمائها المكتوبة في الملف */
const keyOf = <K extends string>(labels: Record<K, string>, v: string) => (Object.keys(labels) as K[]).find((k) => labels[k] === v);
export const UNPAID = "لم يُدفع";

/** اسم مميز لكل موظف في الملف: من تشابهت أسماؤهم يأخذون رقمًا حتى لا تختلط مرتباتهم */
export function staffLabels(staff: { id: string; name: string }[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  for (const s of [...staff].sort((a, b) => a.id.localeCompare(b.id))) {
    const base = s.name.trim();
    let label = base;
    for (let i = 2; used.has(label); i++) label = `${base} (${i})`;
    used.add(label);
    out.set(s.id, label);
  }
  return out;
}

type Cell = ExcelJS.CellValue;

export const str = (v: Cell): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    if ("result" in v && v.result !== undefined) return str(v.result as Cell);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v).trim();
};

const num = (v: Cell): number => {
  const s = normDigits(str(v));
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
};

/** مبلغ قد يكون سالبًا (تصحيح رصيد) */
const signed = (v: Cell): number => {
  const n = Number(normDigits(str(v)).replace("−", "-"));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};

/** تاريخ YYYY-MM-DD من خلية (تاريخ إكسل أو نص) */
const day = (v: Cell): string | null => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = toLatinDigits(str(v)).trim().replace(/\//g, "-");
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) {
    const d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return validDate(d) ? d : null;
  }
  const n = Number(s);
  if (Number.isFinite(n) && n > 20000 && n < 80000) return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
  return null;
};

/** «2026-12» من خلية الشهر */
const monthCell = (v: Cell): string | null => {
  const m = v instanceof Date ? v.toISOString().slice(0, 7) : toLatinDigits(str(v)).slice(0, 7);
  return validMonth(m) ? m : null;
};

/** تفاصيل العميل من 005_clients_strategy.sql. غير الموجود في الملف لا يُذكر هنا */
export type ClientExtra = { kind?: "company" | "person"; pay_day?: number; contact_name?: string; email?: string; website?: string; address?: string; about?: string };
// الأعمدة الإضافية تُقرأ باسمها لا بترتيبها، فالملف القديم بدونها يُستورد كما كان
const EXTRA_HEADS: Record<keyof ClientExtra, string[]> = {
  kind: ["نوع العميل", "النوع"],
  pay_day: ["يوم الدفع", "معاد الدفع", "ميعاد الدفع", "موعد الدفع"],
  contact_name: ["المسؤول", "المسئول", "الشخص المسؤول"],
  email: ["البريد", "البريد الإلكتروني", "الإيميل", "الايميل"],
  website: ["الموقع", "الموقع الإلكتروني"],
  address: ["العنوان"],
  about: ["نبذة", "نبذة عن النشاط", "التفاصيل"],
};
function clientExtra(head: string[], r: Cell[]): ClientExtra {
  const get = (k: keyof ClientExtra) => {
    const i = head.findIndex((h) => EXTRA_HEADS[k].includes(h));
    return i < 0 ? "" : str(r[i]);
  };
  const kind = get("kind");
  const day = Number(normDigits(get("pay_day")).replace(/\D/g, ""));
  const email = get("email").toLowerCase();
  const out: ClientExtra = {
    kind: /شرك|مؤسس|company/i.test(kind) ? "company" : /شخص|فرد|person/i.test(kind) ? "person" : undefined,
    pay_day: Number.isInteger(day) && day >= 1 && day <= 31 ? day : undefined,
    contact_name: get("contact_name").slice(0, 80) || undefined,
    email: /^\S+@\S+\.\S+$/.test(email) ? email.slice(0, 254) : undefined,
    website: (get("website") && normUrl(get("website"))) || undefined,
    address: get("address").slice(0, 200) || undefined,
    about: get("about").slice(0, 2000) || undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

export interface ParsedBackup {
  clients: { name: string; phone: string | null; field: string | null; monthly: boolean; notes: string | null; extra: ClientExtra }[];
  tasks: { date: string | null; client: string; title: string; type: string; status: "todo" | "doing" | "review" | "done"; hours: number; price: number }[];
  payments: { date: string; client: string; method: Method; amount: number; note: string | null }[];
  packages: { date: string | null; client: string; name: string; price: number }[];
  expenses: { date: string; title: string; category: string | null; monthly: boolean; amount: number; method: Method; paid: boolean }[];
  staff: { name: string; title: string | null; salary: number; started_on: string | null; active: boolean }[];
  payslips: { staff: string; month: string; base: number; bonus: number; deduction: number; advance: number; paid_at: string; method: Method; note: string | null }[];
  entries: { staff: string; kind: EntryKind; amount: number; month: string; on_date: string; method: Method; note: string | null }[];
  moves: { date: string; kind: MoveKind; amount: number; method: Method; to_method: Method | null; title: string | null }[];
  appointments: { at: string; client: string; title: string }[];
  strategies: Map<string, StrategySection[]>;
  warnings: string[];
}

function rowsOf(wb: ExcelJS.Workbook, key: keyof typeof SHEETS, firstHeader: string | string[]): Cell[][] & { head?: string[] } {
  const names: string[] = [SHEETS[key].name, ...SHEETS[key].aliases];
  const heads = Array.isArray(firstHeader) ? firstHeader : [firstHeader];
  const ws = wb.worksheets.find((w) => names.includes(w.name.trim()));
  if (!ws) return [];
  const all: Cell[][] = [];
  ws.eachRow({ includeEmpty: false }, (r) => all.push((r.values as Cell[]).slice(1)));
  const h = all.findIndex((r) => heads.includes(str(r[0])));
  if (h < 0) return [];
  const rows: Cell[][] & { head?: string[] } = all.slice(h + 1).filter((r) => r.some((c) => str(c)) && !str(r[0]).startsWith("الإجمالي"));
  rows.head = Array.from(all[h], (c) => str(c));
  return rows;
}

export async function parseBackup(buf: ArrayBuffer): Promise<ParsedBackup> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const warnings: string[] = [];
  const out: ParsedBackup = { clients: [], tasks: [], payments: [], packages: [], expenses: [], staff: [], payslips: [], entries: [], moves: [], appointments: [], strategies: new Map(), warnings };

  const people = rowsOf(wb, "clients", "الاسم");
  for (const r of people) {
    const name = str(r[0]).slice(0, 80);
    if (!name) continue;
    const phone = normPhone(str(r[1]));
    if (phone === null) warnings.push(`رقم هاتف غير صالح للعميل «${name}»؛ تُرك فارغًا.`);
    out.clients.push({ name, phone: phone || null, field: str(r[2]).slice(0, 80) || null, monthly: !!str(r[3]), notes: str(r[4]).slice(0, 2000) || null, extra: clientExtra(people.head ?? [], r) });
  }
  for (const r of rowsOf(wb, "tasks", "التاريخ")) {
    const title = str(r[2]).slice(0, 160);
    const client = str(r[1]);
    if (!title || !client) continue;
    const t = str(r[3]);
    out.tasks.push({ date: day(r[0]), client, title, type: TYPE_IN[t] ?? (t.slice(0, 40) || "other"), status: STATUS_IN[str(r[4])] ?? "todo", hours: num(r[5]), price: num(r[6]) });
  }
  for (const r of rowsOf(wb, "payments", "التاريخ")) {
    const date = day(r[0]);
    const amount = num(r[3]);
    const client = str(r[1]);
    if (!date || !client || amount <= 0) continue;
    out.payments.push({ date, client, method: METHOD_IN[str(r[2])] ?? "cash", amount, note: str(r[4]).slice(0, 500) || null });
  }
  for (const r of rowsOf(wb, "packages", "التاريخ")) {
    const name = str(r[2]).slice(0, 120);
    const client = str(r[1]);
    if (!name || !client) continue;
    out.packages.push({ date: day(r[0]), client, name, price: num(r[3]) });
  }
  const spent = rowsOf(wb, "expenses", "التاريخ");
  for (const r of spent) {
    const date = day(r[0]);
    const title = str(r[1]).slice(0, 120);
    const amount = num(r[4]);
    if (!date || !title || amount <= 0) continue;
    // الطريقة والحالة ليستا في الملفات الأقدم: تُقرآن بالاسم، وبدونهما فالمصروف مدفوع نقدًا
    const at = (h: string) => str(r[(spent.head ?? []).indexOf(h)]);
    out.expenses.push({ date, title, category: str(r[2]).slice(0, 60) || null, monthly: !!str(r[3]), amount, method: METHOD_IN[at("الطريقة")] ?? "cash", paid: at("الحالة") !== UNPAID });
  }
  for (const r of rowsOf(wb, "staff", "الموظف")) {
    const name = str(r[0]).slice(0, 80);
    if (name) out.staff.push({ name, title: str(r[1]).slice(0, 80) || null, salary: num(r[2]), started_on: day(r[3]), active: str(r[4]) !== STOPPED });
  }
  for (const r of rowsOf(wb, "payslips", "الموظف")) {
    const p = { staff: str(r[0]).slice(0, 80), month: monthCell(r[1]), base: num(r[2]), bonus: num(r[3]), deduction: num(r[4]), advance: num(r[5]), paid_at: day(r[6]), method: METHOD_IN[str(r[7])] ?? "cash", note: str(r[8]).slice(0, 500) || null };
    if (p.staff && p.month && p.paid_at && netOf(p) >= 0) out.payslips.push(p as ParsedBackup["payslips"][number]);
  }
  for (const r of rowsOf(wb, "entries", "الموظف")) {
    const e = { staff: str(r[0]).slice(0, 80), kind: keyOf(ENTRY_LABELS, str(r[1])), amount: num(r[2]), month: monthCell(r[3]), on_date: day(r[4]), method: METHOD_IN[str(r[5])] ?? "cash", note: str(r[6]).slice(0, 500) || null };
    if (e.staff && e.kind && e.month && e.on_date && e.amount > 0) out.entries.push(e as ParsedBackup["entries"][number]);
  }
  for (const r of rowsOf(wb, "moves", "التاريخ")) {
    const m = { date: day(r[0]), kind: keyOf(MOVE_LABELS, str(r[1])), amount: signed(r[2]), method: METHOD_IN[str(r[3])] ?? "cash", to_method: METHOD_IN[str(r[4])] ?? null, title: str(r[5]).slice(0, 120) || null };
    const ok = m.date && m.kind && (m.kind === "adjust" || m.amount > 0) && (m.kind === "transfer") === !!m.to_method && m.to_method !== m.method;
    if (ok) out.moves.push(m as ParsedBackup["moves"][number]);
  }
  for (const r of rowsOf(wb, "appointments", ["الموعد", "الميعاد"])) {
    const raw = r[0];
    const s = raw instanceof Date ? raw.toISOString().slice(0, 16).replace("T", " ") : toLatinDigits(str(raw)).trim().replace("T", " ");
    const m = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
    const title = str(r[2]).slice(0, 160);
    if (!m || !title) continue;
    out.appointments.push({ at: `${m[1]} ${(m[2] ?? "12").padStart(2, "0")}:${m[3] ?? "00"}`, client: str(r[1]), title });
  }
  for (const r of rowsOf(wb, "strategies", "العميل")) {
    const client = str(r[0]);
    const title = str(r[1]).slice(0, MAX_SECTION_TITLE);
    const body = str(r[2]).slice(0, MAX_SECTION_BODY);
    if (!client || !title || !body) continue;
    const list = out.strategies.get(client) ?? [];
    if (list.length < MAX_SECTIONS) out.strategies.set(client, [...list, { title, body }]);
  }
  return out;
}

/**
 * يقرن مهام الملف بالمهام الموجودة لتحديثها. قد تتكرر المهمة بالعميل والعنوان والتاريخ نفسه،
 * فكل مهمة موجودة تُستخدم مرة واحدة، ونبدأ بالمتطابقة في الحالة والسعر حتى لا تتبادل المهام حالاتها.
 */
export function pairTasks<A extends { status: string; price: number }, B extends { id: string; status: string; price: number | string }>(rows: A[], existing: B[], key: (r: A) => string, keys: (t: B) => string[]): [A, B][] {
  const pool = new Map<string, B[]>();
  for (const t of existing) for (const k of keys(t)) pool.set(k, [...(pool.get(k) ?? []), t]);
  const used = new Set<string>();
  const pairs: [A, B][] = [];
  const rest: A[] = [];
  const take = (r: A, same: boolean) => {
    const t = pool.get(key(r))?.find((x) => !used.has(x.id) && (!same || (x.status === r.status && Number(x.price) === r.price)));
    if (!t) return false;
    used.add(t.id);
    pairs.push([r, t]);
    return true;
  };
  for (const r of rows) if (!take(r, true)) rest.push(r);
  for (const r of rest) take(r, false);
  return pairs;
}
