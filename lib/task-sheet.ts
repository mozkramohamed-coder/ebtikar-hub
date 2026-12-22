import "server-only";
import ExcelJS from "exceljs";
import { str } from "./backup";
import { STATUS_LABELS, STATUS_ORDER, typeLabel } from "./constants";
import { Bulk, MAX_BULK, type BulkOpts } from "./quick-tasks";

/** أعمدة القالب. العناوين نفسها يعرفها القارئ في lib/quick-tasks.ts */
const COLS: { header: string; width: number; note: string }[] = [
  { header: "المهمة *", width: 38, note: "عنوان المهمة. مطلوب." },
  { header: "العميل *", width: 24, note: "اختر من القائمة أو اكتب اسمًا جديدًا، وسيُضاف العميل تلقائيًا." },
  { header: "النوع", width: 14, note: "اختياري. إن تُرك فارغًا يُحدَّد من عنوان المهمة." },
  { header: "السعر", width: 13, note: "بالجنيه، أرقام فقط." },
  { header: "الموعد النهائي", width: 16, note: "تاريخ مثل 25/12/2026، ويمكنك كتابة: غدًا، الخميس، بعد ٣ أيام." },
  { header: "الحالة", width: 15, note: "اختياري. الافتراضي: لم يبدأ." },
  { header: "الساعات", width: 11, note: "الساعات المتوقعة. اختياري." },
  { header: "الباقة", width: 22, note: "اسم باقة مسجلة لنفس العميل. سعر المهمة عندها ضمن سعر الباقة." },
  { header: "ملاحظات", width: 36, note: "اختياري." },
];

const LISTS = "القوائم";
const FONT = { name: "Calibri", size: 11 };
const HEAD: Partial<ExcelJS.Style> = {
  font: { ...FONT, bold: true, color: { argb: "FFFFFFFF" } },
  fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF5146E1" } },
  alignment: { horizontal: "right", vertical: "middle" },
};

/** قالب إضافة المهام، وفيه عملاء المستخدم وأنواعه كقوائم اختيار */
export async function buildTemplate(o: BulkOpts): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("المهام الجديدة", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = COLS.map((c) => ({ width: c.width }));
  ws.getRow(1).height = 26;
  COLS.forEach((c, i) => {
    const cell = ws.getCell(1, i + 1);
    cell.value = c.header;
    cell.style = HEAD;
  });

  const lists = [
    { title: "العملاء", col: 2, values: o.clients.map((c) => c.name) },
    { title: "الأنواع", col: 3, values: o.types.map(typeLabel) },
    { title: "الحالات", col: 6, values: STATUS_ORDER.map((s) => STATUS_LABELS[s]) },
    { title: "الباقات", col: 8, values: [...new Set(o.packages.map((k) => k.name))] },
  ];
  const last = MAX_BULK + 1;
  COLS.forEach((c, i) => {
    const li = lists.findIndex((l) => l.col === i + 1);
    const list = li >= 0 && lists[li].values.length ? `${LISTS}!$${"ABCD"[li]}$2:$${"ABCD"[li]}$${lists[li].values.length + 1}` : null;
    for (let r = 2; r <= last; r++) {
      const cell = ws.getCell(r, i + 1);
      cell.font = FONT;
      cell.alignment = { horizontal: "right", vertical: "middle", wrapText: i === 8 };
      if (i === 3) cell.numFmt = "#,##0.##";
      if (i === 4) cell.numFmt = "dd/mm/yyyy";
      const prompt = { showInputMessage: true, promptTitle: c.header.replace(" *", ""), prompt: c.note, allowBlank: true, showErrorMessage: false };
      // القوائم اقتراح لا قيد، فالكتابة الحرة مسموحة ويراجعها التطبيق
      cell.dataValidation = list ? { type: "list", formulae: [list], ...prompt } : { type: "custom", formulae: ["TRUE"], ...prompt };
    }
  });

  const g = wb.addWorksheet("طريقة الاستخدام", { views: [{ rightToLeft: true }] });
  g.columns = [{ width: 20 }, { width: 78 }];
  const rows: [string, string][] = [
    ["١", "اكتب مهامك في ورقة «المهام الجديدة»، كل مهمة في صف. المطلوب فقط: المهمة والعميل."],
    ["٢", "احفظ الملف، ثم ارفعه من المهام ← إضافة مجمّعة ← رفع ملف."],
    ["٣", "راجع المهام قبل إضافتها، وعدّل ما تريد من الشاشة نفسها."],
    ["", ""],
    ...COLS.map((c) => [c.header, c.note] as [string, string]),
    ["", ""],
    ["الحد الأقصى", `${MAX_BULK} مهمة في المرة الواحدة.`],
  ];
  rows.forEach(([a, b], i) => {
    g.getCell(i + 1, 1).value = a;
    g.getCell(i + 1, 2).value = b;
    g.getCell(i + 1, 1).font = { ...FONT, bold: true };
    g.getCell(i + 1, 2).font = FONT;
    g.getRow(i + 1).height = 20;
    for (const n of [1, 2]) g.getCell(i + 1, n).alignment = { horizontal: "right", vertical: "middle", wrapText: true };
  });

  const h = wb.addWorksheet(LISTS, { views: [{ rightToLeft: true }], state: "hidden" });
  lists.forEach((l, i) => {
    h.getCell(1, i + 1).value = l.title;
    l.values.forEach((v, r) => (h.getCell(r + 2, i + 1).value = v));
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

// ---------- القراءة ----------
const MAX_ROWS = 2000;
const cellText = (v: ExcelJS.CellValue): string => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (v && typeof v === "object" && "result" in v && v.result instanceof Date) return v.result.toISOString().slice(0, 10);
  if (typeof v === "number") return String(Math.round(v * 100) / 100); // 0.1+0.2
  return str(v).replace(/\s+/g, " ").trim().slice(0, 2100);
};

export function parseCsv(buf: ArrayBuffer): string[][] {
  let s = new TextDecoder("utf-8").decode(buf);
  if (s.includes("\uFFFD")) s = new TextDecoder("windows-1256").decode(buf); // ملفات إكسل العربية القديمة
  const head = s.slice(0, s.search(/\r?\n|$/));
  const sep = ["\t", ";", ","].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a));
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  const end = () => (rows[rows.length - 1].push(cell), (cell = ""));
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) end();
    else if (c === "\n") {
      end();
      rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  end();
  return rows;
}

/** يقرأ أول ورقة فيها عمود للمهمة. null = لا توجد ورقة مناسبة */
export async function readTaskSheet(name: string, buf: ArrayBuffer, today: string): Promise<string[][] | null> {
  const probe = new Bulk({ clients: [], packages: [], types: [], today });
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(buf).slice(0, MAX_ROWS);
    return probe.table(rows.slice(0, 20)) ? rows : null;
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  for (const ws of wb.worksheets) {
    if (ws.state !== "visible") continue;
    const rows: string[][] = [];
    const cols = Math.min(ws.columnCount, 40);
    for (let r = 1; r <= Math.min(ws.rowCount, MAX_ROWS); r++) {
      const row = ws.findRow(r);
      rows.push(row ? Array.from({ length: cols }, (_, i) => cellText(row.findCell(i + 1)?.value ?? null)) : []);
    }
    if (probe.table(rows.slice(0, 20))) return rows;
  }
  return null;
}
