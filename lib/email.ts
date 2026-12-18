import "server-only";
import { siteUrl } from "./env";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface EmailLine {
  label: string;
  value: string;
}

/** قالب بريد بهوية ابتكار، من اليمين لليسار، يعمل في Gmail وOutlook */
export function emailHtml(opts: { title: string; intro?: string; lines?: EmailLine[]; items?: string[]; cta?: { label: string; url: string }; note?: string }) {
  const base = siteUrl();
  const rows = (opts.lines ?? [])
    .map(
      (l) =>
        `<tr><td style="padding:8px 0;color:#7a7f99;font-size:14px">${esc(l.label)}</td><td style="padding:8px 0;color:#06044b;font-size:15px;font-weight:700;text-align:left">${esc(l.value)}</td></tr>`,
    )
    .join("");
  const items = (opts.items ?? []).map((i) => `<li style="margin:0 0 8px;color:#06044b;font-size:15px">${esc(i)}</li>`).join("");
  const cta = opts.cta
    ? `<a href="${esc(opts.cta.url.startsWith("http") ? opts.cta.url : base + opts.cta.url)}" style="display:inline-block;background:#5146e1;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:12px">${esc(opts.cta.label)}</a>`
    : "";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f5f6fa;font-family:Tahoma,'Segoe UI',Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6fa;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e3e6ef;border-radius:16px;overflow:hidden" dir="rtl">
<tr><td style="background:#06044b;padding:20px 24px"><img src="${base}/brand/ebtikar-logo-white.png" alt="Ebtikar" height="34" style="display:block;height:34px"></td></tr>
<tr><td style="padding:28px 24px 8px"><h1 style="margin:0 0 10px;font-size:22px;color:#06044b">${esc(opts.title)}</h1>
${opts.intro ? `<p style="margin:0 0 16px;color:#4a4f6a;font-size:15px;line-height:1.8">${esc(opts.intro)}</p>` : ""}
${rows ? `<table role="presentation" width="100%" style="border-top:1px solid #e3e6ef;margin:8px 0 16px">${rows}</table>` : ""}
${items ? `<ul style="padding:0 18px 0 0;margin:0 0 18px">${items}</ul>` : ""}
${cta ? `<p style="margin:8px 0 20px">${cta}</p>` : ""}
${opts.note ? `<p style="margin:0 0 8px;color:#7a7f99;font-size:13px;line-height:1.7">${esc(opts.note)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e3e6ef;color:#7a7f99;font-size:12px">وصلتك هذه الرسالة لأنك مشترك في منصة ابتكار. يمكنك إيقاف رسائل البريد من <a href="${base}/settings#notifications" style="color:#5146e1">الإعدادات</a>.</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * إرسال بريد عبر Resend. بدون RESEND_API_KEY يُسجَّل في السجل فقط (وضع التطوير).
 * يرجّع true عند النجاح.
 */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] ${to} — ${subject}`);
    return false;
  }
  const from = process.env.EMAIL_FROM || "Ebtikar <onboarding@resend.dev>";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error(`[email] ${res.status} ${await res.text().catch(() => "")}`);
    return res.ok;
  } catch (e) {
    console.error("[email] failed", e);
    return false;
  }
}
