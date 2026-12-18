import "server-only";
import { timingSafeEqual } from "node:crypto";

/** مسارات الجدولة محمية بـ CRON_SECRET (يرسله Vercel Cron تلقائيًا كـ Bearer) */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
