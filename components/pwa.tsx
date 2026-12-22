"use client";

import { useEffect, useState } from "react";
import { BellRing, Download, Loader2, Share, SquarePlus, X } from "lucide-react";
import { cleanKey } from "@/lib/vapid";
import { Mark } from "./ui";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DAY = 86400000;
const snoozed = (key: string) => Number(localStorage.getItem(key) ?? 0) > Date.now();
const snooze = (key: string, days: number) => localStorage.setItem(key, String(Date.now() + days * DAY));

export const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
const PUSH_KEY = cleanKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
/** الخادم جاهز لإرسال الإشعارات. إن لم يكن، فلا نطلب من المستخدم إذنًا بلا فائدة */
export const pushReady = PUSH_KEY.length > 0;
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** يطلب الإذن ويسجّل اشتراك الجهاز لدى الخادم. يرجّع رسالة خطأ أو null */
export async function enablePush(): Promise<string | null> {
  if (!pushSupported()) return isIOS() ? "على الآيفون: ثبّت التطبيق على الشاشة الرئيسية أولًا ثم فعّل الإشعارات من داخله." : "هذا المتصفح لا يدعم الإشعارات.";
  if (!pushReady) return "إشعارات الجوال غير متاحة حاليًا.";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "لم يُسمح بالإشعارات. يمكنك تفعيلها من إعدادات المتصفح للموقع.";
  const reg = await navigator.serviceWorker.ready;
  const key = b64ToUint8(PUSH_KEY);
  let sub = await reg.pushManager.getSubscription();
  // اشتراك بمفتاح قديم لا تصله إشعارات الخادم؛ يُستبدل
  const old = sub?.options.applicationServerKey;
  if (sub && old && !new Uint8Array(old).every((b, i) => b === key[i])) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
  return res.ok ? null : "تعذّر تسجيل الجهاز. حاول مرة أخرى.";
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

/**
 * يظهر للمستخدم بالترتيب:
 * ١) «ثبّت التطبيق» على الجوال إن لم يكن مثبتًا (زر واحد في أندرويد/كروم، وشرح الخطوات في الآيفون).
 * ٢) بعد التثبيت (أو على الكمبيوتر): «فعّل الإشعارات».
 */
export function PwaPrompts() {
  const [bip, setBip] = useState<BIPEvent | null>(null);
  const [mode, setMode] = useState<"install" | "ios" | "push" | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    const mobile = window.matchMedia("(max-width: 1023px)").matches;
    const decide = async () => {
      if (mobile && !isStandalone() && !snoozed("eb-install-snooze")) {
        setMode(isIOS() ? "ios" : "install");
        return;
      }
      if (!pushReady) return;
      if (pushSupported() && Notification.permission === "default" && !snoozed("eb-push-snooze")) setMode("push");
      else if (pushSupported() && Notification.permission === "granted") {
        // تأكيد التسجيل لو الاشتراك موجود محليًا وغير محفوظ (مثلًا بعد تبديل الحساب)
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) }).catch(() => {});
        else if (!snoozed("eb-push-snooze")) setMode("push");
      }
    };
    const onBip = (e: Event) => {
      e.preventDefault();
      setBip(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    const onInstalled = () => setMode(pushReady && pushSupported() && Notification.permission === "default" ? "push" : null);
    window.addEventListener("appinstalled", onInstalled);
    const t = setTimeout(decide, 1200); // لا نزعج المستخدم لحظة فتح الصفحة
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode) return null;

  const close = (key: string, days: number) => {
    snooze(key, days);
    setMode(key === "eb-install-snooze" && pushReady && pushSupported() && Notification.permission === "default" && !snoozed("eb-push-snooze") ? "push" : null);
  };

  return (
    <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-40 mx-auto max-w-md animate-rise lg:bottom-24 lg:end-6 lg:start-auto lg:mx-0" role="dialog" aria-live="polite" aria-label="تنبيه">
      <div className="card relative p-4 shadow-[var(--shadow-pop)]">
        <button
          className="absolute end-2 top-2 grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2"
          aria-label="لاحقًا"
          onClick={() => close(mode === "push" ? "eb-push-snooze" : "eb-install-snooze", mode === "push" ? 3 : 7)}
        >
          <X className="size-4" />
        </button>
        <div className="flex items-start gap-3 pe-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-white">
            {mode === "push" ? <BellRing className="size-6 text-b-600" /> : <Mark className="size-8" />}
          </span>
          <div className="min-w-0 flex-1">
            {mode === "push" ? (
              <>
                <p className="font-bold">فعّل الإشعارات</p>
                <p className="mt-0.5 text-sm leading-6 text-ink-2">ليصلك تذكير المهام المتأخرة والمواعيد والدفعات حتى لو كان التطبيق مغلقًا.</p>
              </>
            ) : (
              <>
                <p className="font-bold">ثبّت تطبيق ابتكار على هاتفك</p>
                <p className="mt-0.5 text-sm leading-6 text-ink-2">يفتح بلمسة من الشاشة الرئيسية، وتصلك الإشعارات وهو مغلق.</p>
              </>
            )}
            {mode === "ios" && (
              <ol className="mt-3 space-y-2 rounded-xl bg-surface-2 p-3 text-sm text-ink-2">
                <li className="flex items-center gap-2">
                  ١. اضغط زر المشاركة <Share className="size-4 text-b-600" aria-label="مشاركة" /> أسفل Safari
                </li>
                <li className="flex items-center gap-2">
                  ٢. اختر «إضافة إلى الشاشة الرئيسية» <SquarePlus className="size-4 text-b-600" aria-hidden />
                </li>
                <li>٣. افتح التطبيق من الشاشة الرئيسية وفعّل الإشعارات.</li>
              </ol>
            )}
            {err && <p className="mt-2 text-sm text-bad-ink">{err}</p>}
            <div className="mt-3 flex gap-2">
              {mode === "install" && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!bip || busy}
                  onClick={async () => {
                    if (!bip) return;
                    setBusy(true);
                    await bip.prompt();
                    const { outcome } = await bip.userChoice;
                    setBusy(false);
                    setBip(null);
                    if (outcome === "dismissed") close("eb-install-snooze", 7);
                  }}
                >
                  <Download className="size-4" /> {bip ? "ثبّت التطبيق" : "من قائمة المتصفح: تثبيت التطبيق"}
                </button>
              )}
              {mode === "push" && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErr(null);
                    const e = await enablePush().catch(() => "تعذّر تفعيل الإشعارات.");
                    setBusy(false);
                    if (e) setErr(e);
                    else setMode(null);
                  }}
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />} السماح بالإشعارات
                </button>
              )}
              <button className="btn btn-ghost btn-sm" onClick={() => close(mode === "push" ? "eb-push-snooze" : "eb-install-snooze", mode === "push" ? 3 : 7)}>
                لاحقًا
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
