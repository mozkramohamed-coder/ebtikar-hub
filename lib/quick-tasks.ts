import { BASE_TYPES, STATUS_LABELS, TYPE_LABELS } from "./constants";
import { addDays, diffDays, monthEnd, monthOf, shiftMonths, validDate } from "./format";
import { normAr } from "./search";
import type { TaskStatus } from "./types";
import { fieldErrors, normDigits, taskFormSchema, toLatinDigits, type FieldErrors } from "./validation";

/**
 * قراءة المهام من نص مكتوب أو من جدول إكسل، بقواعد ثابتة فقط (بلا ذكاء اصطناعي):
 *
 *   العميل: متجر ورد                       ← يسري على كل الأسطر التالية
 *   - تصميم شعار | 2500 | غدًا              ← الترتيب بعد العنوان لا يهم
 *   مونتاج فيديو @مكتب الأفق #مونتاج 1500 الخميس
 */

export const MAX_BULK = 300;

interface Opt {
  id: string;
  name: string;
  client_id?: string;
  hidden?: boolean;
}
export interface BulkOpts {
  clients: Opt[];
  packages: Opt[];
  types: string[];
  /** الموظفون؛ الموقوف ومن لم يقبل دعوته hidden */
  team?: Opt[];
  today: string;
}

export interface BulkRow {
  /** رقم السطر في النص أو الصف في الملف */
  line: number;
  title: string;
  /** اسم العميل كما كُتب؛ client_id فارغ يعني أنه سيُنشأ */
  client: string;
  client_id: string;
  pkg: string;
  package_id: string;
  /** اسم الموظف كما كُتب؛ assignee فارغ يعني أن المهمة لك */
  member: string;
  assignee: string;
  /** ما يراه الموظف. أما notes فلا يراها */
  brief: string;
  type: string;
  status: TaskStatus;
  price: string;
  hours: string;
  due_date: string;
  notes: string;
  /** ما لم نفهمه في حقل بعينه */
  issues: FieldErrors;
}

export const norm = (s: string) => normAr(toLatinDigits(s)).replace(/\s+/g, " ").trim();
const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** قاموس بلا مفاتيح موروثة، فكلمة مثل constructor لا تُعد معروفة */
const dict = <T>(): Record<string, T> => Object.create(null);

// ---------- التواريخ ----------
const WEEKDAYS = dict<number>();
[["الاحد", "الحد"], ["الاثنين", "الاتنين"], ["الثلاثاء", "التلات", "الثلاثا"], ["الاربعاء", "الاربع", "الاربعا"], ["الخميس"], ["الجمعة"], ["السبت"]].forEach((names, i) => names.forEach((n) => (WEEKDAYS[norm(n)] = i)));
const MONTHS = dict<number>();
[["يناير"], ["فبراير"], ["مارس"], ["أبريل", "إبريل"], ["مايو"], ["يونيو", "يونيه"], ["يوليو", "يوليه"], ["أغسطس"], ["سبتمبر"], ["أكتوبر"], ["نوفمبر"], ["ديسمبر"]].forEach((names, i) => names.forEach((n) => (MONTHS[norm(n)] = i + 1)));
const set = (...xs: string[]) => new Set(xs.map(norm));
const TODAY = set("اليوم", "النهارده", "النهاردة");
const TOMORROW = set("غدًا", "غدا", "الغد", "بكره", "بكرة", "بكرا");
const AFTER = set("بعد غد", "بعد الغد", "بعد بكره", "بعد بكرة", "بعد بكرا");
const MONTH_END = set("آخر الشهر", "نهاية الشهر", "أخر الشهر");
const UNIT = dict<[number, "d" | "m"]>();
([["يوم", 1, "d"], ["أيام", 1, "d"], ["يومين", 2, "d"], ["أسبوع", 7, "d"], ["أسابيع", 7, "d"], ["أسبوعين", 14, "d"], ["شهر", 1, "m"], ["شهور", 1, "m"], ["أشهر", 1, "m"], ["شهرين", 2, "m"]] as [string, number, "d" | "m"][]).forEach(([w, n, u]) => (UNIT[norm(w)] = [n, u]));
const NEXT = new RegExp(` (${["القادم", "القادمة", "المقبل", "المقبلة", "الجاي", "الجاية"].map(norm).join("|")})$`);
const DAY_WORD = norm("يوم");
const AFTER_WORD = norm("بعد");

const iso = (y: number, m: number, d: number) => {
  const s = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return validDate(s) ? s : null;
};
/** يوم وشهر بلا سنة: السنة الحالية، إلا لو مرّ عليه أكثر من نصف عام فالمقصود القادمة */
const nearYear = (m: number, d: number, today: string) => {
  const y = Number(today.slice(0, 4));
  const s = iso(y, m, d);
  if (s) return diffDays(today, s) > 180 ? iso(y + 1, m, d) : s;
  return iso(y + 1, m, d); // ٢٩ فبراير
};

/** يفهم: 25/12 و25/12/2026 و2026-12-25 و«25 ديسمبر» و«غدًا» و«الخميس» و«بعد ٣ أيام» و«نهاية الشهر» */
export function parseDay(raw: string, today: string): string | null {
  let s = norm(raw).replace(NEXT, "");
  if (!s) return null;
  if (TODAY.has(s)) return today;
  if (TOMORROW.has(s)) return addDays(today, 1);
  if (AFTER.has(s)) return addDays(today, 2);
  if (MONTH_END.has(s)) return monthEnd(monthOf(today));
  if (s.startsWith(`${DAY_WORD} `)) s = s.slice(DAY_WORD.length + 1);
  const w = words(s);
  if (w[0] in WEEKDAYS) {
    if (w.length > 1) return parseDay(w.slice(1).join(" "), today); // «الخميس 25/12»: التاريخ الصريح يحكم
    const now = new Date(`${today}T12:00:00Z`).getUTCDay();
    return addDays(today, (WEEKDAYS[w[0]] - now + 7) % 7 || 7);
  }
  if (w[0] === AFTER_WORD && w.length >= 2 && w.length <= 3) {
    const u = UNIT[w[w.length - 1]];
    const n = w.length === 3 ? Number(w[1]) : 1;
    if (!u || !Number.isInteger(n) || n < 1 || n > 365) return null;
    return u[1] === "d" ? addDays(today, n * u[0]) : shiftMonths(today, n * u[0]);
  }
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[t ].*)?$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2}|\d{4}))?$/.exec(s);
  if (m) return m[3] ? iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]) : nearYear(+m[2], +m[1], today);
  if (/^\d{1,2}$/.test(w[0]) && w[1] in MONTHS && w.length <= 3) {
    if (w.length === 2) return nearYear(MONTHS[w[1]], +w[0], today);
    return /^\d{4}$/.test(w[2]) ? iso(+w[2], MONTHS[w[1]], +w[0]) : null;
  }
  return null;
}
const looksLikeDate = (s: string) => /^\d{1,4}[-/]\d{1,2}([-/]\d{1,4})?$/.test(norm(s));

// ---------- الحالة والنوع ----------
const STATUS = dict<TaskStatus>();
for (const [k, v] of Object.entries(STATUS_LABELS)) STATUS[norm(v)] = k as TaskStatus;
([["لسه", "todo"], ["جديدة", "todo"], ["شغال", "doing"], ["جاري", "doing"], ["جارية", "doing"], ["مراجعة", "review"], ["تم", "done"], ["اتسلم", "done"], ["تم التنفيذ", "done"], ["مكتملة", "done"]] as [string, TaskStatus][]).forEach(([w, s]) => (STATUS[norm(w)] = s));

const TYPES = dict<string>();
for (const t of BASE_TYPES) TYPES[norm(TYPE_LABELS[t])] = TYPES[t] = t;
([["ويب", "web"], ["موقع", "web"], ["برمجة", "web"], ["فيديو", "video"], ["ديزاين", "design"], ["اخري", "other"]] as const).forEach(([w, t]) => (TYPES[norm(w)] = t));

/** كلمات في العنوان تكفي لمعرفة النوع إن لم يُكتب */
const HINTS: [string, string[]][] = [
  ["design", ["تصميم", "شعار", "لوجو", "هوية", "بوست", "بوستات", "منشور", "منشورات", "بروشور", "كتالوج", "بنر", "بانر", "غلاف", "كارت", "design", "logo"]],
  ["photo", ["تصوير", "صور", "photo"]],
  ["video", ["مونتاج", "فيديو", "فيديوهات", "ريلز", "ريل", "موشن", "video", "reel", "reels", "motion"]],
  ["web", ["موقع", "ويب", "website", "web", "landing", "هبوط"]],
];
const HINT = new Map(HINTS.flatMap(([t, ws]) => ws.map((w) => [norm(w), t] as const)));
export function guessType(title: string): string {
  for (const w of words(norm(title))) {
    const t = HINT.get(w);
    if (t) return t;
  }
  return "other";
}

// ---------- الأرقام ----------
const CURRENCY = /\s*(ج\.?\s?م\.?|ج|جم|جنيه|جنيها|جنيهات|egp|le|l\.e\.?)$/;
const priceOf = (raw: string): { v: string; sure: boolean } | null => {
  const s = norm(raw).toLowerCase();
  if (s === norm("مجانًا") || s === norm("مجاني")) return { v: "0", sure: true };
  const n = s.replace(CURRENCY, "").trim();
  const d = normDigits(n);
  // فواصل الآلاف في أماكنها فقط، حتى لا تُقرأ «1,2» كأنها ١٢
  if (!/^\d+([.٫]\d+)?$/.test(n) && !/^\d{1,3}([,٬،]\d{3})+([.٫]\d+)?$/.test(n)) return null;
  return { v: d, sure: n !== s };
};
const HOUR1 = set("ساعة"), HOUR2 = set("ساعتين", "ساعتان"), HALF = set("نصف ساعة", "نص ساعة");
const HOURS = new RegExp(`^(\\d+(?:[.٫]\\d+)?)\\s*(?:${["ساعة", "ساعات", "س"].map(norm).join("|")}|h|hours?)$`);
const hoursOf = (raw: string): string | null => {
  const s = norm(raw).toLowerCase();
  if (HOUR1.has(s)) return "1";
  if (HOUR2.has(s)) return "2";
  if (HALF.has(s)) return "0.5";
  const m = HOURS.exec(s);
  return m ? normDigits(m[1]) : null;
};

// ---------- الحقول المسمّاة وأعمدة الجدول ----------
type Key = "title" | "client" | "member" | "brief" | "type" | "status" | "price" | "hours" | "due" | "pkg" | "notes";
const KEYS = dict<Key>();
const KEY_NAMES: Record<Key, string[]> = {
  title: ["المهمة", "مهمة", "عنوان المهمة", "العنوان", "اسم المهمة", "التاسك", "تاسك", "task", "title"],
  client: ["العميل", "عميل", "اسم العميل", "client"],
  member: ["الموظف", "موظف", "اسم الموظف", "المسؤول", "المنفذ", "المسؤول عن التنفيذ", "employee", "assignee"],
  brief: ["تعليمات للموظف", "تعليمات الموظف", "التعليمات", "تعليمات", "المطلوب", "brief"],
  type: ["النوع", "نوع", "نوع المهمة", "type"],
  status: ["الحالة", "حالة", "status"],
  price: ["السعر", "سعر", "المبلغ", "price"],
  hours: ["الساعات", "ساعات", "الساعات المتوقعة", "عدد الساعات", "hours"],
  due: ["الموعد", "موعد", "الموعد النهائي", "موعد التسليم", "التسليم", "due", "due date", "deadline"],
  pkg: ["الباقة", "باقة", "package"],
  notes: ["ملاحظات", "ملاحظة", "الملاحظات", "ملاحظات خاصة", "ملاحظات خاصة بك", "notes"],
};
for (const [k, names] of Object.entries(KEY_NAMES)) for (const n of names) KEYS[norm(n).toLowerCase()] = k as Key;
const keyOf = (s: string): Key | undefined => {
  const k = norm(s.replace(/[*()（）]/g, " ").replace(/ج\.م/g, " ")).toLowerCase();
  return KEYS[k];
};
const keyed = (seg: string): [Key, string] | null => {
  const i = seg.search(/[:：]/);
  const k = i > 0 ? keyOf(seg.slice(0, i)) : undefined;
  return k ? [k, seg.slice(i + 1).trim()] : null;
};

// ---------- بناء الصف ----------
type Draft = Partial<Record<Key, string>> & { issues?: FieldErrors; client_id?: string };
/** مفتاح اسم موظف في قاموس البدائل، حتى لا يختلط بعميل يحمل الاسم نفسه */
export const memberKey = (name: string) => `موظف:${norm(name)}`;
const MINE = set("أنا", "انا", "بدون", "-");

export class Bulk {
  private clients: Map<string, Opt>;
  private members = new Map<string, Opt[]>();
  private types: Map<string, string>;
  private alias: Record<string, string>;
  constructor(
    private o: BulkOpts,
    /** اسم كما كُتب ← معرّف العميل أو الموظف الذي اختاره المستخدم بدلًا منه */
    alias: Record<string, string> = {},
  ) {
    this.alias = Object.assign(dict<string>(), alias);
    this.clients = new Map(o.clients.map((c) => [norm(c.name), c]));
    for (const m of o.team ?? []) this.members.set(norm(m.name), [...(this.members.get(norm(m.name)) ?? []), m]);
    this.types = new Map([...Object.entries(TYPES), ...o.types.map((t) => [norm(TYPE_LABELS[t] ?? t), t] as [string, string])]);
  }

  private type = (s: string) => this.types.get(norm(s));

  /** يضع قيمة حقل معروف، ويسجّل ملاحظة إن لم تُفهم */
  private put(d: Draft, k: Key, v: string) {
    const issue = (f: string, m: string) => (d.issues = { ...d.issues, [f]: m });
    if (k === "due") {
      const day = v ? parseDay(v, this.o.today) : "";
      if (day === null) issue("due_date", `لم نفهم الموعد «${v.slice(0, 40)}». اكتبه مثل 25/12`);
      d.due = day ?? "";
    } else if (k === "status") {
      const s = v ? STATUS[norm(v)] : "todo";
      if (!s) issue("status", `الحالة «${v.slice(0, 40)}» غير معروفة`);
      d.status = s ?? "todo";
    } else if (k === "type") d.type = this.type(v) ?? v.replace(/\s+/g, " ");
    else if (k === "price") d.price = priceOf(v)?.v ?? v;
    else if (k === "hours") d.hours = hoursOf(v) ?? priceOf(v)?.v ?? v;
    else d[k] = v;
  }

  /** يتعرّف على معنى جزء بلا اسم: موعد، ساعات، سعر، حالة، نوع. false = غير معروف */
  private take(d: Draft, s: string): boolean {
    if (d.due === undefined && (parseDay(s, this.o.today) || looksLikeDate(s))) this.put(d, "due", s);
    else if (d.hours === undefined && hoursOf(s)) d.hours = hoursOf(s)!;
    else if (d.price === undefined && priceOf(s)) d.price = priceOf(s)!.v;
    else if (d.status === undefined && STATUS[norm(s)]) d.status = STATUS[norm(s)];
    else if (d.type === undefined && this.type(s)) d.type = this.type(s);
    else return false;
    return true;
  }

  /** أطول مجموعة كلمات تبدأ من i ولها معنى؛ يرجّع عددها */
  private window(d: Draft, w: string[], i: number): number {
    for (let n = Math.min(4, w.length - i); n > 0; n--) if (this.take(d, w.slice(i, i + n).join(" "))) return n;
    return 0;
  }

  /** سطر بلا فواصل: @العميل و#النوع، وما في آخره من سعر أو موعد */
  private inline(seg: string, d: Draft, peel: boolean): string {
    const w = words(seg);
    const title: string[] = [];
    const rest: string[] = [];
    let marked = false;
    for (let i = 0; i < w.length; i++) {
      const mark = w[i].length > 1 ? w[i][0] : "";
      if (mark !== "@" && mark !== "#") {
        (marked ? rest : title).push(w[i]);
        continue;
      }
      marked = true;
      const tail = [w[i].slice(1), ...w.slice(i + 1)];
      const known = mark === "@" ? (s: string) => this.clients.has(norm(s)) || norm(s) in this.alias : (s: string) => !!this.type(s);
      let n = Math.min(8, tail.length);
      while (n > 0 && !known(tail.slice(0, n).join(" "))) n--;
      if (mark === "#") {
        n ||= 1;
        this.put(d, "type", tail.slice(0, n).join(" ").replace(/_/g, " "));
      } else {
        // عميل جديد: اسمه حتى العلامة التالية أو أول سعر أو موعد
        if (!n) for (n = 1; n < tail.length && !/^[@#]./.test(tail[n]) && !this.window({ ...d }, tail, n); ) n++;
        d.client = tail.slice(0, n).join(" ").replace(/_/g, " ");
      }
      i += n - 1;
    }
    for (let i = 0; i < rest.length; ) {
      const n = this.window(d, rest, i);
      if (!n) title.push(rest[i]);
      i += n || 1;
    }
    // من آخر العنوان: موعد أو ساعات أو سعر. الرقم المجرد يُعد سعرًا من ١٠٠ فأكثر وما لم يشبه سنة
    peeling: while (peel && title.length > 1) {
      for (let n = Math.min(4, title.length - 1); n > 0; n--) {
        const s = title.slice(-n).join(" ");
        const p = priceOf(s);
        const year = p && +p.v >= 2024 && +p.v <= 2035;
        const ok = p ? d.price === undefined && (p.sure || (+p.v >= 100 && !year)) : (d.due === undefined && !!parseDay(s, this.o.today)) || (d.hours === undefined && !!hoursOf(s));
        if (ok && this.take(d, s)) {
          title.splice(-n);
          continue peeling;
        }
      }
      break;
    }
    return title.join(" ");
  }

  private build(d: Draft, line: number): BulkRow {
    const issues: FieldErrors = { ...d.issues };
    const title = (d.title ?? "").replace(/\s+/g, " ").trim();
    let client = (d.client ?? "").replace(/\s+/g, " ").trim();
    const id = d.client_id ?? this.alias[norm(client)] ?? this.clients.get(norm(client))?.id ?? "";
    if (id) client = this.o.clients.find((c) => c.id === id)?.name ?? client;
    const pkg = (d.pkg ?? "").trim();
    const package_id = pkg && id ? (this.o.packages.find((k) => k.client_id === id && norm(k.name) === norm(pkg))?.id ?? "") : "";
    if (pkg && !package_id) issues.package_id = client ? `لا توجد باقة باسم «${pkg.slice(0, 40)}» لهذا العميل` : "حدد العميل لتُعرف الباقة";
    const { member, assignee, issue } = this.member(d.member);
    if (issue) issues.assignee = issue;
    return {
      line, title, client, client_id: id, pkg, package_id, member, assignee,
      brief: (d.brief ?? "").trim(),
      type: d.type || guessType(title),
      status: (d.status as TaskStatus) || "todo",
      price: package_id ? "" : (d.price ?? ""),
      hours: d.hours ?? "",
      due_date: d.due ?? "",
      notes: (d.notes ?? "").trim(),
      issues,
    };
  }

  /** الإسناد لا يُخمَّن: اسم غير مطابق تمامًا يُراجعه المستخدم، فلا تصل المهمة إلى غير صاحبها */
  private member(raw = ""): { member: string; assignee: string; issue?: string } {
    const name = raw.replace(/\s+/g, " ").trim();
    if (!name || MINE.has(norm(name))) return { member: "", assignee: "" };
    const hits = this.members.get(norm(name)) ?? [];
    const live = hits.filter((m) => !m.hidden);
    const id = this.alias[memberKey(name)] ?? (live.length === 1 ? live[0].id : "");
    if (id) return { member: this.o.team?.find((m) => m.id === id)?.name ?? name, assignee: id };
    const q = `«${name.slice(0, 40)}»`;
    return { member: name, assignee: "", issue: live.length ? `لديك أكثر من موظف باسم ${q}. اختر المقصود` : hits.length ? `${q} موقوف أو لم يقبل دعوتك بعد` : `لا يوجد موظف باسم ${q}` };
  }

  text(text: string): BulkRow[] {
    const lines = text.split(/\r?\n/);
    if (text.includes("\t")) {
      const t = this.table(lines.map((l) => l.split("\t"))); // جدول منسوخ من إكسل بعناوينه
      if (t) return t;
    }
    const out: BulkRow[] = [];
    let base: Draft = {};
    lines.forEach((raw, i) => {
      const s = raw.trim().replace(/^(?:[-–—•*▪☐]\s*|[\d٠-٩]{1,3}[.)\-]\s+)/, "").trim();
      if (!s) return;
      const segs = s.split(/\s*[|؛\t]\s*|\s+\/\s+/).map((x) => x.trim());
      const full = segs.filter(Boolean);
      if (!full.length) return;
      const pairs = full.map(keyed);
      if (pairs.every((p) => p && p[0] !== "title")) {
        // سطر عناوين فقط: يسري على ما بعده حتى يُكتب غيره
        const issues = { ...base.issues };
        for (const [k, v] of pairs as [Key, string][]) {
          delete issues[k === "due" ? "due_date" : k];
          base = { ...base, [k]: undefined, issues };
          if (k === "client") base.pkg = undefined; // الباقة تخص عميلها
          if (v) this.put(base, k, v);
          Object.assign(issues, base.issues);
        }
        return;
      }
      // قيمة السطر تتقدم على القيمة العامة
      const d: Draft = {};
      const unknown: string[] = [];
      full.forEach((seg, j) => {
        const kv = keyed(seg);
        if (kv) this.put(d, kv[0], kv[1]);
        else if (j === 0) d.title = this.inline(seg, d, segs.length === 1);
        else if (/(^|\s)[@#]\S/.test(seg)) {
          const left = this.inline(seg, d, false);
          if (left) unknown.push(left);
        } else if (d.client === undefined && (this.clients.has(norm(seg)) || norm(seg) in this.alias)) d.client = seg;
        else if (d.member === undefined && this.members.has(norm(seg))) d.member = seg;
        else if (!this.take(d, seg)) unknown.push(seg);
      });
      if (unknown.length && !d.client && !base.client) d.client = unknown.shift();
      if (unknown.length) d.notes = [d.notes, ...unknown].filter(Boolean).join(" · ");
      const sameClient = !d.client || norm(d.client) === norm(base.client ?? "");
      const merged: Draft = { ...base, ...(sameClient ? {} : { pkg: undefined }), ...d };
      merged.issues = { ...(d.due === undefined && base.issues?.due_date ? { due_date: base.issues.due_date } : {}), ...(d.status === undefined && base.issues?.status ? { status: base.issues.status } : {}), ...d.issues };
      out.push(this.build(merged, i + 1));
    });
    return out;
  }

  /**
   * جدول بصف عناوين. null = لا يوجد عمود للمهمة مع عمود آخر معروف.
   * عميل الصف من خانته، وإلا فصاحب القالب: file معرّفه المحفوظ في الملف، ثم اسمه فوق العناوين، ثم page الذي رُفع الملف من صفحته.
   */
  table(rows: string[][], from: { file?: string; page?: string } = {}): BulkRow[] | null {
    const h = rows.slice(0, 20).findIndex((r) => {
      const ks = r.map(keyOf);
      return ks.includes("title") && ks.some((k) => k && k !== "title");
    });
    if (h < 0) return null;
    const cols = rows[h].map(keyOf);
    const known = (id?: string) => this.o.clients.find((c) => c.id === id);
    const top = rows.slice(0, h).map((r) => r.map((c) => (c ?? "").trim()).filter(Boolean)).find((r) => r.length > 1 && keyOf(r[0]) === "client")?.[1];
    const owner = known(from.file) ?? (top ? undefined : known(from.page));
    const base: Draft = owner ? { client: owner.name, client_id: owner.id } : { client: top };
    const out: BulkRow[] = [];
    rows.slice(h + 1).forEach((r, i) => {
      const cells = r.map((c) => (c ?? "").trim());
      if (!cells.some((c, j) => c && cols[j]) || /^الإجمالي/.test(cells.find(Boolean) ?? "")) return;
      const d: Draft = {};
      cols.forEach((k, j) => {
        if (k && cells[j] && d[k] === undefined) this.put(d, k, cells[j]);
      });
      out.push(this.build(d.client === undefined ? { ...base, ...d } : d, h + i + 2));
    });
    return out;
  }
}

// ---------- الفحص ----------
const ANY_ID = "00000000-0000-4000-8000-000000000000";

/** التعليمات تُحفظ مع الإسناد. مهمة بلا موظف تنتقل تعليماتها إلى ملاحظاتها حتى لا تضيع */
export const notesOf = (r: { assignee: string; brief: string; notes: string }) => (r.assignee ? r.notes : [r.notes, r.brief].map((s) => s.trim()).filter(Boolean).join("\n"));

/** نفس قواعد نموذج المهمة، مع السماح بعميل جديد بالاسم */
export function rowErrors(r: BulkRow): FieldErrors {
  const p = taskFormSchema.safeParse({ ...r, notes: notesOf(r), client_id: r.client_id || (r.client.trim() ? ANY_ID : "") });
  const e = p.success ? {} : fieldErrors(p.error);
  if (!r.client_id && !r.client.trim()) e.client_id = "اكتب اسم العميل";
  else if (!r.client_id && r.client.trim().length > 80) e.client_id = "اسم العميل طويل جدًا";
  return { ...e, ...r.issues };
}

export const dupKey = (client: string, title: string, due: string | null) => `${client}|${norm(title)}|${due ?? ""}`;

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** عميل أو موظف مسجل اسمه قريب مما كُتب: خطأ إملائي أو جزء من الاسم */
export function similar(name: string, clients: Opt[]): Opt | null {
  const n = norm(name);
  if (n.length < 3) return null;
  let best: { c: Opt; d: number } | null = null;
  for (const c of clients) {
    const m = norm(c.name);
    const part = m.length >= 3 && (` ${m} `.includes(` ${n} `) || ` ${n} `.includes(` ${m} `));
    const d = part ? 0.5 : Math.abs(m.length - n.length) > 2 ? 99 : distance(n, m);
    if (d <= (n.length >= 6 ? 2 : 1) && (!best || d < best.d)) best = { c, d };
  }
  return best?.c ?? null;
}
