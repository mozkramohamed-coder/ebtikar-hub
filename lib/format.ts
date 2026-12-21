// التواريخ تُحسب بتوقيت القاهرة، والأرقام تُعرض بالأرقام العربية.
const TZ = "Africa/Cairo";
const LOCALE = "ar-EG";

/** تاريخ اليوم YYYY-MM-DD بتوقيت القاهرة */
export function todayCairo(now = new Date()): string {
  return toCairoDate(now.toISOString());
}

/** يحوّل أي طابع زمني إلى YYYY-MM-DD بتوقيت القاهرة */
export function toCairoDate(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** الوقت HH:MM بتوقيت القاهرة (لحقول الوقت) */
export const toCairoTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export function monthEnd(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, "0")}`;
}

const utc = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export function addDays(date: string, n: number): string {
  return new Date(utc(date) + n * 86400000).toISOString().slice(0, 10);
}

/** a - b بالأيام */
export function diffDays(a: string, b: string): number {
  return Math.round((utc(a) - utc(b)) / 86400000);
}

/** يتحقق أن التاريخ موجود فعلًا في التقويم (٣٠ فبراير مرفوض) */
export const validDate = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s;
export const validMonth = (s: string | null | undefined): s is string => !!s && validDate(`${s}-01`);

/** نفس اليوم قبل أو بعد n شهر، مع ضبط آخر الشهر */
export function shiftMonths(date: string, n: number): string {
  const ym = addMonths(monthOf(date), n);
  const end = monthEnd(ym);
  const same = `${ym}-${date.slice(8)}`;
  return same > end ? end : same;
}

const dt = (date: string) => new Date(utc(date.slice(0, 10)) + 12 * 3600000);

export const fmtDate = (date: string) => new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" }).format(dt(date));
export const fmtDateFull = (date: string) =>
  new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(dt(date));
export const fmtWeekday = (date: string) => new Intl.DateTimeFormat(LOCALE, { weekday: "long", timeZone: "UTC" }).format(dt(date));
export const fmtMonth = (ym: string) => new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" }).format(dt(`${ym}-01`));
export const fmtMonthShort = (ym: string) => new Intl.DateTimeFormat(LOCALE, { month: "short", timeZone: "UTC" }).format(dt(`${ym}-01`));
export const fmtTime = (iso: string) => new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone: TZ }).format(new Date(iso));

export const fmtNum = (n: number, digits = 0) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: digits }).format(n);

/** مختصر للمحاور: ٢٠ ألف، ١٫٥ مليون */
export const fmtCompact = (n: number) => new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** مبلغ بالجنيه: ١٢٬٥٠٠ ج.م */
export const money = (n: number) => `${fmtNum(Math.round(n * 100) / 100, 2)} ج.م`;

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** "YYYY-MM-DD" + "HH:MM" بتوقيت القاهرة ← ISO (يراعي التوقيت الصيفي) */
export function cairoToIso(date: string, time: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(guess);
  const h = Number(parts.find((p) => p.type === "hour")!.value);
  const offset = (h - guess.getUTCHours() + 24) % 24;
  return new Date(guess.getTime() - offset * 3600000).toISOString();
}
