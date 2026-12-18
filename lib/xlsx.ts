/**
 * كاتب ملفات Excel (.xlsx) بسيط من غير أي مكتبات خارجية.
 * بيدعم: كذا شيت، اتجاه يمين لشمال، تنسيق الهيدر، الفلوس، التواريخ، الفورميولا، تجميد الهيدر والفلتر.
 */

export type CellStyle = "header" | "money" | "date" | "totalMoney" | "totalText" | "title" | "bold" | "num" | "note";

export type Cell =
  | null
  | undefined
  | string
  | number
  | { v?: string | number | null; f?: string; style?: CellStyle };

export interface Sheet {
  name: string;
  rows: Cell[][];
  /** عرض كل عمود بالحروف */
  widths?: number[];
  /** رقم صف الهيدر (يبدأ من 1) عشان يتجمّد ويتحط عليه فلتر */
  headerRow?: number;
  /** آخر صف داخل الفلتر */
  filterLastRow?: number;
}

const STYLE_ID: Record<CellStyle, number> = {
  header: 1,
  money: 2,
  date: 3,
  totalMoney: 4,
  totalText: 5,
  title: 6,
  bold: 7,
  num: 8,
  note: 9,
};

export function colName(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const xmlEsc = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** YYYY-MM-DD -> رقم التاريخ في Excel */
function dateSerial(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 + 25569;
}

function cellXml(cell: Cell, ref: string): string {
  if (cell === null || cell === undefined || cell === "") return "";
  const obj = typeof cell === "object" ? cell : { v: cell };
  const s = obj.style ? ` s="${STYLE_ID[obj.style]}"` : "";
  let v = obj.v;
  if (obj.style === "date" && typeof v === "string") {
    const n = dateSerial(v);
    if (n !== null) v = n;
  }
  if (obj.f) {
    const val = typeof v === "number" && Number.isFinite(v) ? `<v>${v}</v>` : "";
    return `<c r="${ref}"${s}><f>${xmlEsc(obj.f)}</f>${val}</c>`;
  }
  if (v === null || v === undefined || v === "") return s ? `<c r="${ref}"${s}/>` : "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return `<c r="${ref}"${s}><v>${v}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
}

function sheetXml(sh: Sheet): string {
  const maxCols = Math.max(1, ...sh.rows.map((r) => r.length), sh.widths?.length ?? 0);
  const pane = sh.headerRow
    ? `<pane ySplit="${sh.headerRow}" topLeftCell="A${sh.headerRow + 1}" activePane="bottomLeft" state="frozen"/>`
    : "";
  const cols = sh.widths?.length
    ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const rows = sh.rows
    .map((r, ri) => {
      const cells = r.map((c, ci) => cellXml(c, `${colName(ci)}${ri + 1}`)).join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  const filter =
    sh.headerRow && sh.filterLastRow && sh.filterLastRow > sh.headerRow
      ? `<autoFilter ref="A${sh.headerRow}:${colName(maxCols - 1)}${sh.filterLastRow}"/>`
      : "";
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18"/>` +
    cols +
    `<sheetData>${rows}</sheetData>` +
    filter +
    `</worksheet>`
  );
}

const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/><numFmt numFmtId="166" formatCode="#,##0"/></numFmts>` +
  `<fonts count="4">` +
  `<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>` +
  `<font><b/><sz val="14"/><color rgb="FF3730A3"/><name val="Calibri"/><family val="2"/></font>` +
  `</fonts>` +
  `<fills count="4">` +
  `<fill><patternFill patternType="none"/></fill>` +
  `<fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FF4F46E5"/><bgColor indexed="64"/></patternFill></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFE0E7FF"/><bgColor indexed="64"/></patternFill></fill>` +
  `</fills>` +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
  `<border><left/><right/><top style="thin"><color rgb="FF6366F1"/></top><bottom style="thin"><color rgb="FF6366F1"/></bottom><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="10">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` +
  `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment horizontal="center"/></xf>` +
  `<xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>` +
  `<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>` +
  `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment wrapText="1" vertical="top"/></xf>` +
  `</cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

/** أسماء الشيتات: 31 حرف بحد أقصى ومن غير رموز ممنوعة، ومن غير تكرار */
function safeNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n, i) => {
    let base = n.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || `Sheet${i + 1}`;
    let name = base;
    let k = 2;
    while (used.has(name.toLowerCase())) {
      const suffix = ` ${k++}`;
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLowerCase());
    base = name;
    return base;
  });
}

// ---------- ZIP (stored, من غير ضغط) ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.data);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    locals.push(new Uint8Array(lh.buffer), name, data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, 0, true);
    ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    centrals.push(new Uint8Array(ch.buffer), name);

    offset += 30 + name.length + data.length;
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);

  const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((s, b) => s + b.length, 0));
  let p = 0;
  for (const b of parts) {
    out.set(b, p);
    p += b.length;
  }
  return out;
}

export function buildXlsx(sheets: Sheet[]): Uint8Array {
  const names = safeNames(sheets.map((s) => s.name));
  const files = [
    {
      name: "[Content_Types].xml",
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        sheets
          .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
          .join("") +
        `</Types>`,
    },
    {
      name: "_rels/.rels",
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<bookViews><workbookView/></bookViews>` +
        `<sheets>${names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
        `<calcPr calcId="191029" fullCalcOnLoad="1"/>` +
        `</workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        sheets
          .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
          .join("") +
        `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`,
    },
    { name: "xl/styles.xml", data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
  ];
  return zip(files);
}

// ---------- مساعدات لبناء الشيتات ----------

export interface Column<T> {
  header: string;
  width?: number;
  kind?: "text" | "money" | "date" | "num" | "note";
  value: (row: T) => string | number | null | undefined;
  /** يتجمع في صف الإجمالي */
  sum?: boolean;
}

const KIND_STYLE: Record<NonNullable<Column<unknown>["kind"]>, CellStyle | undefined> = {
  text: undefined,
  money: "money",
  date: "date",
  num: "num",
  note: "note",
};

/**
 * شيت جدول: عنوان + هيدر + صفوف + صف إجمالي بفورميولا SUBTOTAL
 * (يعني لو فلترت في Excel، الإجمالي بيتحسب على الظاهر بس).
 */
export function tableSheet<T>(name: string, title: string | string[], cols: Column<T>[], data: T[], totalLabel = "الإجمالي"): Sheet {
  const titles = Array.isArray(title) ? title : [title];
  const rows: Cell[][] = titles.map((t, i) => [{ v: t, style: i === 0 ? "title" : "note" }]);
  rows.push([]);
  const headerRow = rows.length + 1;
  rows.push(cols.map((c) => ({ v: c.header, style: "header" as const })));
  for (const item of data) {
    rows.push(
      cols.map((c) => {
        const v = c.value(item);
        const style = KIND_STYLE[c.kind ?? "text"];
        return style ? { v: v ?? null, style } : v;
      }),
    );
  }
  const first = headerRow + 1;
  const last = headerRow + data.length;
  if (cols.some((c) => c.sum)) {
    rows.push(
      cols.map((c, i) => {
        if (c.sum) {
          const total = data.reduce((s, r) => s + (Number(c.value(r)) || 0), 0);
          return {
            f: data.length ? `SUBTOTAL(9,${colName(i)}${first}:${colName(i)}${last})` : "0",
            v: Math.round(total * 100) / 100,
            style: c.kind === "num" ? ("totalText" as const) : ("totalMoney" as const),
          };
        }
        return { v: i === 0 ? `${totalLabel} (${data.length})` : "", style: "totalText" as const };
      }),
    );
  }
  return {
    name,
    rows,
    widths: cols.map((c) => c.width ?? 14),
    headerRow,
    filterLastRow: last,
  };
}

/** اسم ملف آمن للتحميل (ASCII) + اسم عربي للمتصفحات اللي بتدعمه */
export function xlsxResponse(bytes: Uint8Array, asciiName: string, arabicName?: string): Response {
  const disp = arabicName
    ? `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(arabicName)}`
    : `attachment; filename="${asciiName}"`;
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": disp,
      "Cache-Control": "no-store",
    },
  });
}
