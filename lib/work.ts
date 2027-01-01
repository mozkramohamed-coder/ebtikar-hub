/** ثوابت ودوال تسليم المهام، مشتركة بين المتصفح والخادم */
export const BUCKET = "task-files";
export const MAX_FILE = 50 * 1024 * 1024;
export const MAX_FILES = 10;
/** سقف لكل مهمة حتى لا تستهلك مهمة واحدة التخزين كله */
export const MAX_TASK_BYTES = 500 * 1024 * 1024;
export const MAX_TASK_FILES = 100;
export const MAX_DELIVERIES = 50;
export const MAX_MEMBERS = 50;

export interface DeliveryFile {
  path: string;
  name: string;
  size: number;
}
export interface Delivery {
  id: string;
  note: string | null;
  url: string | null;
  files: DeliveryFile[];
  feedback: string | null;
  feedback_at: string | null;
  created_at: string;
}
export const DELIVERY_COLS = "id, note, url, files, feedback, feedback_at, created_at";

/** نص فيه مبلغ (٥٠٠ ج، 1200 جنيه، EGP 300): يُنبَّه صاحبه قبل أن يراه الموظف */
export const hasAmount = (s: string) => /[\d٠-٩][\d٠-٩.,٫٬]*\s*(?:ج(?:\s?\.?\s?م)?|جنيه\p{L}*|ألف|الاف|آلاف|egp|l\.?e|\$|usd)(?![\p{L}\d])|(?:egp|\$|السعر|سعر\p{L}*|بسعر|تكلفة|ميزانية)\s*:?\s*[\d٠-٩]/iu.test(s);

const BLOCKED = new Set(["exe", "bat", "cmd", "com", "scr", "msi", "vbs", "ps1", "jar", "apk", "lnk", "reg", "hta", "dmg", "pkg"]);

export function fileExt(name: string): string {
  const m = /\.([A-Za-z0-9]{1,10})$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}

/** اسم للعرض والتنزيل: بلا مسارات ولا رموز خفية تغيّر اتجاه الاسم أو تخفي امتداده */
export const cleanName = (name: string) =>
  name
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .trim()
    .slice(-150) || "file";

/** سبب رفض الملف، أو null إن كان مقبولًا */
export function fileProblem(f: { name: string; size: number }): string | null {
  if (BLOCKED.has(fileExt(f.name))) return `«${f.name}»: هذا النوع من الملفات غير مسموح. اضغطه في ملف ZIP.`;
  if (f.size > MAX_FILE) return `«${f.name}» أكبر من ٥٠ ميجابايت. ارفعه على Google Drive وضع رابطه في خانة الرابط.`;
  if (f.size <= 0) return `«${f.name}» فارغ.`;
  return null;
}

export function fmtSize(bytes: number): string {
  const [n, u] = bytes < 1024 * 1024 ? [Math.max(1, Math.round(bytes / 1024)), "ك.ب"] : [Math.round(bytes / 104857.6) / 10, "م.ب"];
  return `${new Intl.NumberFormat("ar-EG").format(n)} ${u}`;
}

/** يقبل الرابط بلا https:// ويرفض أي بروتوكول آخر. null = غير صحيح */
export function normUrl(raw: string): string | null {
  const s = raw.trim();
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") && !u.username && u.href.length <= 2000 ? u.href : null;
  } catch {
    return null;
  }
}

/** يقسّم النص إلى أجزاء عادية وروابط قابلة للضغط */
export function linkParts(text: string): { text: string; href?: string }[] {
  return text
    .split(/(https?:\/\/[^\s<>"]+)/g)
    .filter(Boolean)
    .flatMap((t) => {
      if (!/^https?:\/\//.test(t)) return [{ text: t }];
      const tail = /[.,;:!?)\]،؛؟]+$/.exec(t)?.[0] ?? "";
      const href = tail ? t.slice(0, -tail.length) : t;
      return [{ text: href, href }, ...(tail ? [{ text: tail }] : [])];
    });
}

/** رسالة بيانات الدخول التي يرسلها صاحب النشاط للموظف */
export const inviteText = (name: string, site: string) => [`مرحبًا ${name}،`, "أضفتك إلى فريقي على المنصة لمتابعة مهامك وتسليمها.", "", `الرابط: ${site}/join`, "", "ادخل بحسابك الحالي وكلمة مرورك المعتادة، ثم اضغط «انضمام»."].join("\n");
export const credsText = (c: { name: string; email: string; password: string }, site: string) =>
  [`مرحبًا ${c.name}،`, "هذا حسابك على المنصة لمتابعة مهامك وتسليمها:", "", `الرابط: ${site}/login`, `البريد: ${c.email}`, `كلمة المرور المؤقتة: ${c.password}`, "", "ستختار كلمة مرور خاصة بك عند أول دخول."].join("\n");
