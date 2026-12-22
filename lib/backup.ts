import "server-only";
import ExcelJS from "exceljs";
import { normDigits, normPhone, toLatinDigits } from "./validation";

/** أسماء الأوراق والأعمدة في ملف النسخة الاحتياطية (نفس صيغة النسخة القديمة) */
/**
 * أوراق ملف النسخة الاحتياطية. التصدير بالأسماء الجديدة، والاستيراد يقبل أيضًا
 * أسماء ملف النسخة القديمة (aliases) لأن الأعمدة بنفس الترتيب.
 */
export const SHEETS = {
  clients: { name: "العملاء", aliases: [], headers: ["الاسم", "الهاتف", "المجال", "شهري", "ملاحظات"] },
  tasks: { name: "المهام", aliases: ["الشغل"], headers: ["التاريخ", "العميل", "المهمة", "النوع", "الحالة", "الساعات", "السعر"] },
  payments: { name: "الدفعات", aliases: ["الفلوس"], headers: ["التاريخ", "العميل", "الطريقة", "المبلغ", "ملاحظة"] },
  packages: { name: "الباقات", aliases: ["الباكدجات"], headers: ["التاريخ", "العميل", "الباقة", "السعر"] },
  expenses: { name: "المصروفات", aliases: ["المصاريف"], headers: ["التاريخ", "المصروف", "التصنيف", "شهري؟", "المبلغ"] },
  appointments: { name: "المواعيد", aliases: [], headers: ["الموعد", "العميل", "العنوان"] },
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
export const METHOD_IN: Record<string, "cash" | "vodafone" | "instapay" | "bank"> = {
  كاش: "cash",
  نقدًا: "cash",
  نقدا: "cash",
  "فودافون كاش": "vodafone",
  إنستاباي: "instapay",
  انستاباي: "instapay",
  بنك: "bank",
  "تحويل بنكي": "bank",
};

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

/** تاريخ YYYY-MM-DD من خلية (تاريخ إكسل أو نص) */
const day = (v: Cell): string | null => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = toLatinDigits(str(v)).trim().replace(/\//g, "-");
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const n = Number(s);
  if (Number.isFinite(n) && n > 20000 && n < 80000) return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
  return null;
};

export interface ParsedBackup {
  clients: { name: string; phone: string | null; field: string | null; monthly: boolean; notes: string | null }[];
  tasks: { date: string | null; client: string; title: string; type: string; status: "todo" | "doing" | "review" | "done"; hours: number; price: number }[];
  payments: { date: string; client: string; method: "cash" | "vodafone" | "instapay" | "bank"; amount: number; note: string | null }[];
  packages: { date: string | null; client: string; name: string; price: number }[];
  expenses: { date: string; title: string; category: string | null; monthly: boolean; amount: number }[];
  appointments: { at: string; client: string; title: string }[];
  warnings: string[];
}

function rowsOf(wb: ExcelJS.Workbook, key: keyof typeof SHEETS, firstHeader: string | string[]): Cell[][] {
  const names: string[] = [SHEETS[key].name, ...SHEETS[key].aliases];
  const heads = Array.isArray(firstHeader) ? firstHeader : [firstHeader];
  const ws = wb.worksheets.find((w) => names.includes(w.name.trim()));
  if (!ws) return [];
  const all: Cell[][] = [];
  ws.eachRow({ includeEmpty: false }, (r) => all.push((r.values as Cell[]).slice(1)));
  const h = all.findIndex((r) => heads.includes(str(r[0])));
  if (h < 0) return [];
  return all.slice(h + 1).filter((r) => r.some((c) => str(c)) && !str(r[0]).startsWith("الإجمالي"));
}

export async function parseBackup(buf: ArrayBuffer): Promise<ParsedBackup> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const warnings: string[] = [];
  const out: ParsedBackup = { clients: [], tasks: [], payments: [], packages: [], expenses: [], appointments: [], warnings };

  for (const r of rowsOf(wb, "clients", "الاسم")) {
    const name = str(r[0]).slice(0, 80);
    if (!name) continue;
    const phone = normPhone(str(r[1]));
    if (phone === null) warnings.push(`رقم هاتف غير صالح للعميل «${name}»؛ تُرك فارغًا.`);
    out.clients.push({ name, phone: phone || null, field: str(r[2]).slice(0, 80) || null, monthly: !!str(r[3]), notes: str(r[4]).slice(0, 2000) || null });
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
  for (const r of rowsOf(wb, "expenses", "التاريخ")) {
    const date = day(r[0]);
    const title = str(r[1]).slice(0, 120);
    const amount = num(r[4]);
    if (!date || !title || amount <= 0) continue;
    out.expenses.push({ date, title, category: str(r[2]).slice(0, 60) || null, monthly: !!str(r[3]), amount });
  }
  for (const r of rowsOf(wb, "appointments", ["الموعد", "الميعاد"])) {
    const raw = r[0];
    const s = raw instanceof Date ? raw.toISOString().slice(0, 16).replace("T", " ") : toLatinDigits(str(raw)).trim().replace("T", " ");
    const m = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
    const title = str(r[2]).slice(0, 160);
    if (!m || !title) continue;
    out.appointments.push({ at: `${m[1]} ${(m[2] ?? "12").padStart(2, "0")}:${m[3] ?? "00"}`, client: str(r[1]), title });
  }
  return out;
}
