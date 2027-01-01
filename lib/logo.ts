/** شعارات العملاء: رابط العرض وفحص الملف، مشتركة بين المتصفح والخادم */
export const LOGO_BUCKET = "client-logos";
/** بعد التصغير في المتصفح يكون الشعار عادة أقل من ٥٠ ك.ب */
export const MAX_LOGO = 1024 * 1024;
export const LOGO_SIDE = 400;

export const logoUrl = (path: string | null | undefined) => (path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${LOGO_BUCKET}/${path}` : null);

/** النوع من محتوى الملف نفسه، لا من اسمه ولا مما يعلنه المتصفح */
export function imageType(b: Uint8Array): "webp" | "png" | null {
  const at = (i: number, s: string) => [...s].every((c, n) => b[i + n] === c.charCodeAt(0));
  if (at(0, "RIFF") && at(8, "WEBP")) return "webp";
  if (b[0] === 0x89 && at(1, "PNG")) return "png";
  return null;
}

/** حدود الشعار داخل الصورة بعد تجاهل الهامش الشفاف أو الأبيض، حتى لا يظهر صغيرًا داخل مربعه */
export function logoBox(px: Uint8ClampedArray, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, opaque = 0, dark = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 12) continue;
      opaque++;
      if (px[i] > 246 && px[i + 1] > 246 && px[i + 2] > 246) continue;
      dark++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  // شعار أبيض على خلفية شفافة: لا يظهر على مربع أبيض، فنضع خلفه لونًا داكنًا
  const white = opaque > 0 && opaque < w * h * 0.95 && dark < opaque * 0.02;
  return { white, box: white || x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}
