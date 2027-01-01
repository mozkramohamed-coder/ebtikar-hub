import "server-only";
import { after } from "next/server";
import { imageType, LOGO_BUCKET, MAX_LOGO } from "./logo";
import { supabaseAdmin } from "./supabase/admin";

const KEY_MISSING = "رفع الشعار يحتاج SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel.";

/** يحفظ الشعار باسم عشوائي ويرجّع مساره. الملف وصل مصغّرًا من المتصفح، ونفحص محتواه هنا. */
export async function storeLogo(ownerId: string, file: File): Promise<{ path: string } | { error: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: KEY_MISSING };
  if (file.size > MAX_LOGO) return { error: "صورة الشعار كبيرة. جرّب صورة أصغر." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: "صيغة الشعار غير مدعومة. جرّب PNG أو JPG." };
  const path = `${ownerId}/${crypto.randomUUID()}.${type}`;
  const { error } = await supabaseAdmin().storage.from(LOGO_BUCKET).upload(path, bytes, { contentType: `image/${type}`, cacheControl: "31536000" });
  if (error) {
    console.error("[logo]", error.message);
    return { error: "تعذّر رفع الشعار. حاول مرة أخرى." };
  }
  return { path };
}

/** يحذف شعارًا قديمًا بعد الرد. لا يمس إلا ملفات صاحبه. */
export function dropLogo(ownerId: string, path: string | null | undefined) {
  if (!path?.startsWith(`${ownerId}/`) || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  after(async () => {
    const { error } = await supabaseAdmin().storage.from(LOGO_BUCKET).remove([path]);
    if (error) console.error("[logo] remove", error.message);
  });
}
