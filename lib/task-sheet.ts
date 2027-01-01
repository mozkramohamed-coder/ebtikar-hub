import "server-only";
import ExcelJS from "exceljs";
import { str } from "./backup";
import { STATUS_LABELS, STATUS_ORDER, typeLabel } from "./constants";
import { Bulk, MAX_BULK, type BulkOpts } from "./quick-tasks";

interface Col {
  header: string;
  width: number;
  note: string;
  list?: string[];
  fmt?: string;
  wrap?: boolean;
}
/** أعمدة القالب. العناوين نفسها يعرفها القارئ في lib/quick-tasks.ts */
function columns(o: BulkOpts, client: boolean): Col[] {
  const team = (o.team ?? []).map((m) => m.name);
  const pkgs = [...new Set(o.packages.map((k) => k.name))];
  return [
    { header: "المهمة *", width: 38, note: "عنوان المهمة. مطلوب." },
    ...(client ? [] : [{ header: "العميل *", width: 24, note: "اختر من القائمة أو اكتب اسمًا جديدًا، وسيُضاف العميل تلقائيًا.", list: o.clients.map((c) => c.name) }]),
    ...(team.length
      ? [
          { header: "الموظف", width: 20, note: "اختر من القائمة، وتصله المهمة فور إضافتها. اتركه فارغًا إن كنت ستنفذها بنفسك.", list: team },
          { header: "تعليمات للموظف", width: 40, note: "ما يراه الموظف مع المهمة: المطلوب والمقاسات والروابط. لا تكتب فيه مبالغ.", wrap: true },
        ]
      : []),
    { header: "الموعد النهائي", width: 16, note: "تاريخ مثل 25/12/2026، ويمكنك كتابة: غدًا، الخميس، بعد ٣ أيام.", fmt: "dd/mm/yyyy" },
    { header: "النوع", width: 14, note: "اختياري. إن تُرك فارغًا يُحدَّد من عنوان المهمة.", list: o.types.map(typeLabel) },
    { header: "السعر", width: 13, note: "بالجنيه، أرقام فقط. لا يراه الموظف.", fmt: "#,##0.##" },
    { header: "الحالة", width: 15, note: "اختياري. الافتراضي: لم يبدأ.", list: STATUS_ORDER.map((s) => STATUS_LABELS[s]) },
    { header: "الساعات", width: 11, note: "الساعات المتوقعة. اختياري." },
    ...(client && !pkgs.length ? [] : [{ header: "الباقة", width: 22, note: "اسم باقة مسجلة لنفس العميل. سعر المهمة عندها ضمن سعر الباقة.", list: pkgs }]),
    { header: "ملاحظات خاصة", width: 36, note: "اختياري. لك وحدك، ولا يراها الموظف.", wrap: true },
  ];
}

const LISTS = "القوائم";
const FONT = { name: "Calibri", size: 11 };
const HEAD: Partial<ExcelJS.Style> = {
  font: { ...FONT, bold: true, color: { argb: "FFFFFFFF" } },
  fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF5146E1" } },
  alignment: { horizontal: "right", vertical: "middle" },
};

const CLIENT_ID = "معرّف العميل";

/** قالب إضافة المهام بقوائم المستخدم. مع client يُكتب اسمه فوق الجدول بدل عمود العميل */
export async function buildTemplate(o: BulkOpts, client?: { id: string; name: string }): Promise<Uint8Array> {
  const cols = columns(o, !!client);
  const head = client ? 2 : 1;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("المهام الجديدة", { views: [{ rightToLeft: true, state: "frozen", ySplit: head }] });
  ws.columns = cols.map((c) => ({ width: c.width }));
  if (client) {
    ws.getRow(1).height = 30;
    cols.forEach((_, i) => (ws.getCell(1, i + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF0FF" } }));
    for (const [i, v] of ["العميل", client.name].entries()) {
      ws.getCell(1, i + 1).value = v;
      ws.getCell(1, i + 1).font = { ...FONT, size: 13, bold: true, color: { argb: "FF05014A" } };
      ws.getCell(1, i + 1).alignment = { horizontal: "right", vertical: "middle" };
    }
  }
  ws.getRow(head).height = 26;
  cols.forEach((c, i) => {
    const cell = ws.getCell(head, i + 1);
    cell.value = c.header;
    cell.style = HEAD;
  });

  const lists = cols.filter((c) => c.list?.length);
  cols.forEach((c, i) => {
    const col = "ABCDEFGH"[lists.indexOf(c)];
    const list = col ? `${LISTS}!$${col}$2:$${col}$${c.list!.length + 1}` : null;
    for (let r = head + 1; r <= head + MAX_BULK; r++) {
      const cell = ws.getCell(r, i + 1);
      cell.font = FONT;
      cell.alignment = { horizontal: "right", vertical: "middle", wrapText: !!c.wrap };
      if (c.fmt) cell.numFmt = c.fmt;
      const prompt = { showInputMessage: true, promptTitle: c.header.replace(" *", ""), prompt: c.note, allowBlank: true, showErrorMessage: false };
      // القوائم اقتراح لا قيد، فالكتابة الحرة مسموحة ويراجعها التطبيق
      cell.dataValidation = list ? { type: "list", formulae: [list], ...prompt } : { type: "custom", formulae: ["TRUE"], ...prompt };
    }
  });

  const g = wb.addWorksheet("طريقة الاستخدام", { views: [{ rightToLeft: true }] });
  g.columns = [{ width: 20 }, { width: 78 }];
  const rows: [string, string][] = [
    ["١", `اكتب مهامك في ورقة «المهام الجديدة»، كل مهمة في صف. المطلوب فقط: ${client ? "عنوان المهمة" : "المهمة والعميل"}.`],
    ["٢", client ? `احفظ الملف، ثم ارفعه من صفحة العميل «${client.name}» ← مهام من ملف.` : "احفظ الملف، ثم ارفعه من المهام ← إضافة مجمّعة ← رفع ملف."],
    ["٣", "راجع المهام قبل إضافتها، وعدّل ما تريد من الشاشة نفسها."],
    ["", ""],
    ...cols.map((c) => [c.header, c.note] as [string, string]),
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
    h.getCell(1, i + 1).value = l.header.replace(" *", "");
    l.list!.forEach((v, r) => (h.getCell(r + 2, i + 1).value = v));
  });
  if (client) {
    // يبقى الملف لعميله حتى لو تغيّر اسمه بعد التنزيل
    h.getCell(1, lists.length + 1).value = CLIENT_ID;
    h.getCell(2, lists.length + 1).value = client.id;
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

// ---------- القراءة ----------
const MAX_ROWS = 2000;
const cellText = (v: ExcelJS.CellValue): string => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (v && typeof v === "object" && "result" in v && v.result instanceof Date) return v.result.toISOString().slice(0, 10);
  if (typeof v === "number") return String(Math.round(v * 100) / 100); // 0.1+0.2
  return str(v).replace(/[^\S\n]+/g, " ").trim().slice(0, 4100); // أسطر التعليمات تبقى كما كُتبت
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

/** يقرأ أول ورقة فيها عمود للمهمة، ومعرّف العميل إن كان القالب خاصًا به. null = لا توجد ورقة مناسبة */
export async function readTaskSheet(name: string, buf: ArrayBuffer, today: string): Promise<{ rows: string[][]; client?: string } | null> {
  const probe = new Bulk({ clients: [], packages: [], types: [], today });
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(buf).slice(0, MAX_ROWS);
    return probe.table(rows.slice(0, 20)) ? { rows } : null;
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ids = wb.getWorksheet(LISTS);
  let client: string | undefined;
  ids?.getRow(1).eachCell((c, i) => {
    if (cellText(c.value) === CLIENT_ID) client = cellText(ids.getCell(2, i).value);
  });
  for (const ws of wb.worksheets) {
    if (ws.state !== "visible") continue;
    const rows: string[][] = [];
    const cols = Math.min(ws.columnCount, 40);
    for (let r = 1; r <= Math.min(ws.rowCount, MAX_ROWS); r++) {
      const row = ws.findRow(r);
      rows.push(row ? Array.from({ length: cols }, (_, i) => cellText(row.findCell(i + 1)?.value ?? null)) : []);
    }
    if (probe.table(rows.slice(0, 20))) return { rows, client };
  }
  return null;
}
