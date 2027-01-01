import "server-only";
import { createECDH } from "node:crypto";
import * as webpush from "web-push";
import { after } from "next/server";
import { supabaseAdmin } from "./supabase/admin";
import { cleanKey, vapidSubject } from "./vapid";
import { emailHtml, sendEmail, type EmailLine } from "./email";

export interface Notice {
  userId: string;
  kind: string;
  title: string;
  body?: string;
  /** مسار داخلي يفتحه الإشعار */
  url?: string;
  /** يمنع تكرار نفس التذكير */
  dedupeKey?: string;
  /** يُرسل بالبريد أيضًا (لو المستخدم لم يوقف البريد) */
  email?: { subject: string; intro?: string; lines?: EmailLine[]; items?: string[]; cta?: string; note?: string } | false;
  /** إشعار أمني: يُرسل بالبريد حتى لو أوقف المستخدم رسائل البريد */
  security?: boolean;
}

let vapidReady: boolean | null = null;
/** المفتاحان موجودان وصحيحان ومن الزوج نفسه */
export function vapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const pub = cleanKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const priv = cleanKey(process.env.VAPID_PRIVATE_KEY);
  vapidReady = false;
  if (pub && priv) {
    try {
      const pair = createECDH("prime256v1");
      pair.setPrivateKey(Buffer.from(priv, "base64url"));
      if (pair.getPublicKey("base64url") !== pub) throw new Error("المفتاح العام لا يخص المفتاح الخاص");
      webpush.setVapidDetails(vapidSubject(process.env.VAPID_SUBJECT), pub, priv);
      vapidReady = true;
    } catch (e) {
      // مفتاح غير صالح يوقف إشعارات الجوال فقط، ولا يمنع البريد والإشعارات داخل المنصة
      console.error("[push] مفاتيح VAPID غير صالحة:", (e as Error).message);
    }
  }
  return vapidReady;
}

/** إشعار داخل المنصة + إشعار للجوال/المتصفح + بريد عند الحاجة. لا يرمي أخطاء أبدًا. */
export async function notify(n: Notice): Promise<{ created: boolean; pushed: number; emailed: boolean }> {
  const out = { created: false, pushed: 0, emailed: false };
  try {
    const db = supabaseAdmin();
    const { data: row, error } = await db
      .from("notifications")
      .upsert(
        { owner_id: n.userId, kind: n.kind, title: n.title.slice(0, 160), body: n.body?.slice(0, 600) ?? null, url: n.url ?? "/notifications", dedupe_key: n.dedupeKey ?? null },
        { onConflict: "owner_id,dedupe_key", ignoreDuplicates: true },
      )
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!row && n.dedupeKey) return out; // أُرسل من قبل
    out.created = true;

    const { data: prof } = await db.from("profiles").select("notify_email, notify_push").eq("id", n.userId).maybeSingle();

    if ((prof?.notify_push ?? true) && vapid()) {
      const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("owner_id", n.userId);
      const payload = JSON.stringify({ title: n.title, body: n.body ?? "", url: n.url ?? "/notifications", tag: n.dedupeKey ?? n.kind });
      await Promise.all(
        (subs ?? []).map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, urgency: "high" });
            out.pushed++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            // الاشتراك انتهى (أُلغي التثبيت أو سُحب الإذن)
            if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
            else console.error("[push]", code, (e as Error).message);
          }
        }),
      );
    }

    if (n.email && ((prof?.notify_email ?? true) || n.security)) {
      const { data: u } = await db.auth.admin.getUserById(n.userId);
      const to = u.user?.email;
      if (to) {
        out.emailed = await sendEmail(
          to,
          n.email.subject,
          emailHtml({
            title: n.title,
            intro: n.email.intro ?? n.body,
            lines: n.email.lines,
            items: n.email.items,
            cta: n.email.cta ? { label: n.email.cta, url: n.url ?? "/" } : undefined,
            note: n.email.note,
          }),
        );
      }
    }
  } catch (e) {
    console.error("[notify]", (e as Error).message);
  }
  return out;
}

/** يرسل بعد انتهاء الرد للمستخدم، فلا يبطئ الحفظ. لا يعمل إلا لو مفتاح الخادم مضبوط. */
export function notifyLater(n: Notice) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  after(() => notify(n));
}
