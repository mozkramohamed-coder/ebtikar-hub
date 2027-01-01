"use client";

import { useEffect, useState, useTransition } from "react";
import { BellRing, Loader2, Mail, Send, Smartphone } from "lucide-react";
import { savePrefs } from "@/app/notify-actions";
import { disablePush, enablePush, isStandalone, pushKeyBroken, pushReady, pushSupported, sendTestPush, TEST_ACTION } from "./pwa";
import { toast } from "./toast";

function Toggle({ on, onChange, label, hint, icon: Icon }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string; icon: typeof Mail }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-3">
      <Icon className="mt-0.5 size-5 shrink-0 text-b-600" />
      <span className="flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-ink-3">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-b-600" : "bg-line-2"} peer-focus-visible:ring-4 peer-focus-visible:ring-b-100`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "start-[22px]" : "start-0.5"}`} />
      </span>
    </label>
  );
}

export function NotificationSettings({ initial, employee = false }: { employee?: boolean; initial: { notify_email: boolean; notify_push: boolean; daily_digest_hour: number } }) {
  const [prefs, setPrefs] = useState(initial);
  const [, start] = useTransition();
  const [device, setDevice] = useState<"unsupported" | "not-ready" | "ios-install" | "off" | "on" | "denied" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!pushReady) return setDevice("not-ready");
      if (!pushSupported()) return setDevice(/iPhone|iPad/.test(navigator.userAgent) && !isStandalone() ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setDevice("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setDevice(sub && Notification.permission === "granted" ? "on" : "off");
    })();
  }, []);

  const update = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    const prev = prefs;
    setPrefs(next); // تحديث متفائل
    start(async () => {
      const e = await savePrefs(next);
      if (e) {
        setPrefs(prev);
        toast(e, "bad");
      } else toast("تم الحفظ");
    });
  };

  return (
    <div>
      <div className="mb-4 rounded-xl border border-line p-4">
        <p className="flex items-center gap-2 font-semibold">
          <Smartphone className="size-5 text-b-600" /> إشعارات هذا الجهاز
        </p>
        <p className="mt-1 text-sm leading-6 text-ink-2">
          {device === "on" && "مفعّلة: ستصلك الإشعارات حتى لو كان التطبيق مغلقًا."}
          {device === "off" && "غير مفعّلة على هذا الجهاز. بعد تفعيلها يظهر هنا زر لإرسال إشعار تجريبي."}
          {device === "denied" && "منعت الإشعارات لهذا الموقع. افتح إعدادات المتصفح ← إعدادات الموقع ← الإشعارات ← سماح، ثم أعد تحميل الصفحة."}
          {device === "ios-install" && "على الآيفون: من Safari اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من هناك لتفعيل الإشعارات (iOS 16.4 أو أحدث)."}
          {device === "not-ready" && `${pushKeyBroken ? "مفتاح الإشعارات العام على الخادم غير صحيح." : "إشعارات الجوال غير متاحة حاليًا."} تصلك التنبيهات داخل المنصة وبالبريد.`}
          {device === "unsupported" && "هذا المتصفح لا يدعم الإشعارات. جرّب Chrome أو Edge أو Safari الحديث."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {device === "off" && (
            <button
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const e = await enablePush().catch(() => "تعذّر التفعيل.");
                setBusy(false);
                if (e) toast(e, "bad");
                else {
                  setDevice("on");
                  toast("تم تفعيل الإشعارات على هذا الجهاز", "ok", TEST_ACTION);
                }
              }}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />} السماح بالإشعارات
            </button>
          )}
          {device === "on" && (
            <>
              <button
                className="btn btn-soft btn-sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await sendTestPush();
                  setBusy(false);
                }}
              >
                <Send className="size-4" /> إرسال إشعار تجريبي
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  await disablePush();
                  setDevice("off");
                  toast("أُوقفت الإشعارات على هذا الجهاز");
                }}
              >
                إيقاف على هذا الجهاز
              </button>
            </>
          )}
        </div>
      </div>
      <div className="divide-y divide-line">
        <Toggle icon={BellRing} label="الإشعارات الفورية" hint={employee ? "المهام الجديدة، وطلبات التعديل، والمواعيد." : "المهام المتأخرة، والمواعيد قبلها بساعة، وتسليمات الموظفين."} on={prefs.notify_push} onChange={(v) => update({ notify_push: v })} />
        <Toggle icon={Mail} label={employee ? "رسائل البريد" : "ملخص يومي بالبريد"} hint={employee ? "نسخة من التنبيهات على بريدك. تنبيهات الأمان تُرسل دائمًا." : "رسالة صباحية بمهام اليوم والمتأخرات والمستحقات. تنبيهات الأمان تُرسل دائمًا."} on={prefs.notify_email} onChange={(v) => update({ notify_email: v })} />
        <label className="flex items-center gap-3 py-3">
          <span className="flex-1 font-semibold">وقت الملخص اليومي</span>
          <select className="field-input h-10 w-32" value={prefs.daily_digest_hour} onChange={(e) => update({ daily_digest_hour: Number(e.target.value) })}>
            {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => (
              <option key={h} value={h}>
                {new Intl.DateTimeFormat("ar-EG", { hour: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 1, h)))}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
