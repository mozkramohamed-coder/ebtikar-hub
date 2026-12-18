/** يقبل مسارًا داخليًا فقط، لمنع التحويل إلى موقع خارجي */
export function safeNext(v: unknown, fallback = "/"): string {
  if (typeof v !== "string" || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback;
  return v;
}
