"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Eye, Link2, ListChecks, Loader2, MessageCircle, RefreshCw, Target, Wallet } from "lucide-react";
import { renewShare, saveShare } from "@/app/client-actions";
import { fmtDate, fmtTime, toCairoDate } from "@/lib/format";
import type { ShareSettings } from "@/lib/strategy";
import { waLink } from "@/lib/whatsapp";
import { confirm } from "./modal";
import { Switch } from "./switch";
import { toast } from "./toast";
import { Section } from "./ui";

const OFFLINE = { error: "تعذّر الاتصال. لم يتغير شيء." };
type Flag = "active" | "show_strategy" | "show_tasks" | "show_dues";

/** صفحة العميل: رابط خاص، وما يظهر فيه، وإرساله على واتساب */
export function SharePanel({ clientId, name, phone, business, share, strategyReady, origin }: { clientId: string; name: string; phone: string | null; business: string; share: ShareSettings | null; strategyReady: boolean; origin: string }) {
  const [s, setS] = useState<ShareSettings>(share ?? { token: "", active: false, show_strategy: false, show_tasks: true, show_dues: false, message: null, viewed_at: null });
  const [text, setText] = useState(share?.message ?? "");
  const [busy, setBusy] = useState("");
  const url = s.token ? `${origin}/c/${s.token}` : "";

  const set = async (k: Flag, v: boolean) => {
    const prev = s;
    setS({ ...s, [k]: v });
    setBusy(k);
    // أول تفعيل يحفظ كل الاختيارات الظاهرة أمامك
    const r = await saveShare(clientId, { [k]: v }).catch(() => OFFLINE);
    setBusy("");
    if ("error" in r) {
      setS(prev);
      return toast(r.error, "bad");
    }
    setS(r.share);
    toast(k === "active" ? (v ? "الرابط يعمل الآن" : "أُوقف الرابط") : "تم الحفظ");
  };
  const wa = `مرحبًا ${name}،\nهذه صفحتك الخاصة لدى ${business}، وفيها ${[s.show_tasks && "متابعة الأعمال", s.show_strategy && strategyReady && "الاستراتيجية", s.show_dues && "كشف الحساب"].filter(Boolean).join(" و") || "التفاصيل"}:\n${url}`;

  return (
    <div className="grid items-start gap-5 md:gap-6 lg:grid-cols-2">
      <Section title="رابط العميل" hint="يفتحه العميل بلا حساب ولا كلمة مرور">
        <div className="-mt-2 border-b border-line">
          <Switch icon={Link2} label="تفعيل الرابط" hint={s.active ? "كل من معه الرابط يستطيع فتحه" : "متوقف: لا يفتحه أحد"} on={s.active} disabled={!!busy} onChange={(v) => void set("active", v)} />
        </div>
        {s.active ? (
          <div className="mt-4 space-y-3">
            <p className="truncate rounded-xl bg-page px-3 py-2.5 text-end text-sm text-ink-2" dir="ltr" data-share-url>
              {url}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <a href={phone ? waLink(phone, wa) : `https://wa.me/?text=${encodeURIComponent(wa)}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary col-span-2">
                <MessageCircle className="size-[18px]" aria-hidden /> إرسال على واتساب
              </a>
              <button type="button" className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(url).then(() => toast("نُسخ الرابط"), () => toast("تعذّر النسخ. حدّد الرابط وانسخه يدويًا.", "bad"))}>
                <Copy className="size-[18px]" aria-hidden /> نسخ
              </button>
              <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                <ExternalLink className="size-[18px]" aria-hidden /> معاينة
              </a>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-3">
              <span className="inline-flex items-center gap-1.5">
                <Eye className="size-4" aria-hidden />
                {s.viewed_at ? `آخر فتح: ${fmtDate(toCairoDate(s.viewed_at))}، ${fmtTime(s.viewed_at)}` : "لم يُفتح بعد"}
              </span>
              <button
                type="button"
                className="link inline-flex h-9 items-center gap-1.5"
                disabled={!!busy}
                onClick={async () => {
                  if (!(await confirm({ title: "إصدار رابط جديد؟", text: "يتوقف الرابط الحالي فورًا، ويلزم إرسال الرابط الجديد للعميل.", confirmLabel: "إصدار" }))) return;
                  setBusy("renew");
                  const r = await renewShare(clientId).catch(() => OFFLINE);
                  setBusy("");
                  if ("error" in r) return toast(r.error, "bad");
                  setS(r.share);
                  toast("صدر رابط جديد، وتوقف القديم");
                }}
              >
                <RefreshCw className={`size-4 ${busy === "renew" ? "animate-spin" : ""}`} aria-hidden /> رابط جديد
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm leading-7 text-ink-2">اختر ما يظهر للعميل، ثم فعّل الرابط وأرسله إليه.</p>
        )}
      </Section>

      <Section title="ما يظهر في الصفحة">
        <div className="-my-3 divide-y divide-line">
          <Switch icon={ListChecks} label="الأعمال وحالتها" hint="العناوين والمواعيد والحالة، بلا أسعار" on={s.show_tasks} disabled={!!busy} onChange={(v) => void set("show_tasks", v)} />
          <Switch icon={Target} label="الاستراتيجية" hint={strategyReady ? "الأقسام والملفات" : "لم تكتب استراتيجية لهذا العميل بعد"} on={s.show_strategy} disabled={!!busy} onChange={(v) => void set("show_strategy", v)} />
          <Switch icon={Wallet} label="المبالغ المستحقة" hint="البنود غير المدفوعة وإجماليها" on={s.show_dues} disabled={!!busy} onChange={(v) => void set("show_dues", v)} />
        </div>
        <form
          className="mt-6 border-t border-line pt-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("message");
            const r = await saveShare(clientId, { message: text }).catch(() => OFFLINE);
            setBusy("");
            if ("error" in r) return toast(r.error, "bad");
            setS(r.share);
            toast("حُفظت التفاصيل");
          }}
        >
          <label htmlFor="share-message" className="mb-1.5 block text-sm font-semibold">
            تفاصيل ترسلها للعميل
          </label>
          <textarea id="share-message" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} className="field-input h-auto py-2.5 leading-7" placeholder="تظهر أعلى صفحته: ما اتفقتما عليه، أو روابط، أو ملاحظة" />
          <button type="submit" className="btn btn-secondary btn-sm mt-2" disabled={!!busy || text.trim() === (s.message ?? "")}>
            {busy === "message" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} حفظ التفاصيل
          </button>
        </form>
      </Section>
    </div>
  );
}
