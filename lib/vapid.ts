/** يزيل ما قد يُنسخ مع المفتاح بالخطأ: مسافات أو علامات تنصيص أو علامة = في آخره */
export const cleanKey = (s: string | undefined) => (s ?? "").replace(/[\s"']/g, "").replace(/=+$/, "");

/** عنوان التواصل: رابط https أو بريد. البريد وحده يُقبل ويُضاف له mailto: */
export const vapidSubject = (s: string | undefined) => {
  const v = (s ?? "").replace(/[\s"']/g, "");
  if (/^(mailto:|https:\/\/)/.test(v)) return v;
  return v.includes("@") ? `mailto:${v}` : "mailto:notifications@ebtikar.app";
};
