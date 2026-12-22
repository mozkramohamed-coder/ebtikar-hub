/** يزيل ما قد يُنسخ مع المفتاح بالخطأ: اسمه قبله، أو مسافات، أو علامات تنصيص، أو علامة = في آخره */
export const cleanKey = (s: string | undefined) => (s ?? "").replace(/[\s"']/g, "").replace(/=+$/, "").replace(/^[A-Z_]+=/, "");

/** عنوان التواصل: رابط https أو بريد. البريد وحده يُقبل ويُضاف له mailto: */
export const vapidSubject = (s: string | undefined) => {
  const v = (s ?? "").replace(/[\s"']/g, "");
  if (/^(mailto:|https:\/\/)/.test(v)) return v;
  return v.includes("@") ? `mailto:${v}` : "mailto:notifications@ebtikar.app";
};

/** المفتاح العام كما يحتاجه المتصفح: ٦٥ بايت تبدأ بـ 4. null = منسوخ ناقصًا أو ليس المفتاح العام */
export function publicKeyBytes(key: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_+/-]{87}$/.test(key)) return null;
  const raw = atob(`${key}=`.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return bytes.length === 65 && bytes[0] === 4 ? bytes : null;
}

/** سبب فشل تسجيل المتصفح في خدمة الإشعارات، بكلام يمكن العمل به */
export function pushErrorText(name: string, brave = false): string {
  if (name === "AbortError")
    return brave
      ? "متصفح Brave يوقف خدمة الإشعارات. افتح brave://settings/privacy وفعّل «Use Google services for push messaging»، ثم أعد تشغيل المتصفح."
      : "خدمة الإشعارات في المتصفح لا تستجيب. أغلق النافذة الخاصة أو VPN إن وُجدا وحاول مرة أخرى، أو جرّب Chrome أو Edge.";
  if (name === "NotAllowedError") return "المتصفح يمنع الإشعارات لهذا الموقع. اسمح بها من إعدادات الموقع، ولا تستخدم نافذة خاصة.";
  if (name === "InvalidAccessError" || name === "InvalidCharacterError") return "مفتاح الإشعارات العام على الخادم غير صحيح.";
  return `تعذّر تفعيل الإشعارات${name ? ` (${name})` : ""}. حاول مرة أخرى.`;
}
