import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "../env";

/** عميل Supabase على الخادم يعمل بجلسة المستخدم (RLS مفعّلة) */
export async function supabaseServer() {
  const store = await cookies();
  const { url, anonKey } = env();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // يُستدعى من Server Component؛ الـ proxy يتولى تجديد الجلسة
        }
      },
    },
  });
}
