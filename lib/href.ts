export type Params = Record<string, string | undefined>;
/** رابط بالقيم غير الفارغة فقط؛ يُستخدم في الخادم والمتصفح */
export const href = (base: string, p: Params) => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return q ? `${base}?${q}` : base;
};
