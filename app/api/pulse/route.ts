import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** آخر إشعار للمستخدم الحالي فقط؛ تسأل عنه الصفحة المفتوحة لتعرف أن شيئًا تغيّر دون تحميل كل البيانات */
export async function GET() {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("notifications").select("id, kind, title, url").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  return NextResponse.json(data ?? { id: null }, { headers: { "cache-control": "private, no-store" } });
}
