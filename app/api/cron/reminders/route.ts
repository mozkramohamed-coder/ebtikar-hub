import { supabaseAdmin } from "@/lib/supabase/admin";
import { cronAuthorized, unauthorized } from "@/lib/cron-auth";
import { notify } from "@/lib/notify";
import { fmtDateFull, fmtNum, fmtTime, toCairoDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * تذكير قبل المواعيد بساعة تقريبًا. يُستدعى كل ١٥ دقيقة (Supabase pg_cron + pg_net).
 * مفتاح منع التكرار لكل موعد يضمن تذكيرًا واحدًا فقط.
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  const db = supabaseAdmin();
  const now = Date.now();
  const { data, error } = await db
    .from("appointments")
    .select("id, owner_id, title, starts_at, client_id")
    .gte("starts_at", new Date(now).toISOString())
    .lte("starts_at", new Date(now + 75 * 60_000).toISOString())
    .limit(500);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const clientIds = [...new Set((data ?? []).map((a) => a.client_id).filter(Boolean))] as string[];
  const { data: cl } = clientIds.length ? await db.from("clients").select("id, name").in("id", clientIds) : { data: [] };
  const names = new Map((cl ?? []).map((c) => [c.id, c.name]));

  const res = await Promise.all(
    (data ?? []).map((a) => {
      const mins = Math.max(0, Math.round((new Date(a.starts_at).getTime() - now) / 60_000));
      const who = a.client_id ? names.get(a.client_id) : null;
      return notify({
        userId: a.owner_id,
        kind: "appointment",
        title: `موعد بعد ${mins <= 1 ? "دقيقة" : mins <= 10 ? `${fmtNum(mins)} دقائق` : `${fmtNum(mins)} دقيقة`}: ${a.title}`,
        body: `${fmtTime(a.starts_at)}${who ? ` — ${who}` : ""}`,
        url: `/calendar?m=${toCairoDate(a.starts_at).slice(0, 7)}&day=${toCairoDate(a.starts_at)}`,
        dedupeKey: `appt:${a.id}`,
        email: {
          subject: `تذكير بموعد: ${a.title} الساعة ${fmtTime(a.starts_at)}`,
          lines: [
            { label: "الموعد", value: a.title },
            { label: "التاريخ", value: fmtDateFull(toCairoDate(a.starts_at)) },
            { label: "الوقت", value: fmtTime(a.starts_at) },
            ...(who ? [{ label: "العميل", value: who }] : []),
          ],
          cta: "افتح التقويم",
        },
      });
    }),
  );
  return Response.json({ ok: true, checked: data?.length ?? 0, sent: res.filter((r) => r.created).length });
}
