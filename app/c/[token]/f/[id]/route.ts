import { clientPage } from "@/lib/share";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BUCKET } from "@/lib/work";

export const dynamic = "force-dynamic";

/** ملف من استراتيجية العميل: رابط مؤقت قصير، بعد التأكد أن صفحته ما زالت تُظهرها */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const p = await clientPage(token);
  const f = p?.strategy?.files.find((x) => x.path.split("/").pop()!.split(".")[0] === id);
  const back = () => Response.redirect(new URL(`/c/${token}`, req.url), 303);
  if (!f) return back();
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(f.path, 120);
  if (error) {
    console.error("[share] file", error.message);
    return back();
  }
  return new Response(null, { status: 303, headers: { Location: `${data.signedUrl}&download=${encodeURIComponent(f.name)}`, "Cache-Control": "no-store" } });
}
