import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { notify, vapid } from "@/lib/notify";

/** إشعار تجريبي لكل أجهزة المستخدم */
export async function POST() {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.VAPID_PRIVATE_KEY) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  if (!vapid()) return NextResponse.json({ error: "bad_keys" }, { status: 500 });
  const r = await notify({
    userId: user.id,
    kind: "test",
    title: "الإشعارات تعمل ✓",
    body: "هكذا ستصلك تذكيرات المهام والمواعيد والدفعات حتى لو كان التطبيق مغلقًا.",
    url: "/notifications",
  });
  if (!r.pushed) return NextResponse.json({ error: "not_delivered" }, { status: 502 });
  return NextResponse.json({ ok: true, pushed: r.pushed });
}
