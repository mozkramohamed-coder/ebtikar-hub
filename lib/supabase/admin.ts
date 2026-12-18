import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * عميل بصلاحيات كاملة (يتجاوز RLS). للخادم فقط: المهام المجدولة وإرسال الإشعارات.
 * المفتاح يوضع في متغيرات بيئة Vercel فقط، ولا يُكتب في الكود أبدًا.
 */
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY غير مضبوط");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
