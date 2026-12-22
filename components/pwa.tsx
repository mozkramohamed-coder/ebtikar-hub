"use client";

import { useEffect, useState } from "react";
import { BellRing, Download, Loader2, Share, SquarePlus, X } from "lucide-react";
import { cleanKey, publicKeyBytes, pushErrorText } from "@/lib/vapid";
import { toast } from "./toast";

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
const PUSH_BYTES = publicKeyBytes(PUSH_KEY);
export const pushReady = !!PUSH_BYTES;
/** المفتاح موجود لكنه منسوخ خطأ */
export const pushKeyBroken = !!PUSH_KEY && !PUSH_BYTES;
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** يطلب الإذن ويسجّل اشتراك الجهاز لدى الخادم. يرجّع رسالة خطأ أو null */
export async function enablePush(): Promise<string | null> {
  if (!pushSupported()) return isIOS() ? "على الآيفون: ثبّت التطبيق على الشاشة الرئيسية أولًا ثم فعّل الإشعارات من داخله." : "هذا المتصفح لا يدعم الإشعارات.";
  if (!PUSH_BYTES) return PUSH_KEY ? pushErrorText("InvalidAccessError") : "إشعارات الجوال غير متاحة حاليًا.";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "لم يُسمح بالإشعارات. يمكنك تفعيلها من إعدادات المتصفح للموقع.";

  let sub: PushSubscription;
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 10000))]);
    if (!reg) return "لم يكتمل تجهيز التطبيق في المتصفح. أعد تحميل الصفحة وحاول مرة أخرى.";
    sub = await subscribe(reg, PUSH_BYTES);
  } catch (e) {
    console.error("[push]", e);
    return pushErrorText((e as Error).name, "brave" in navigator);
  }
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) }).catch(() => null);
  if (!res) return "تعذّر الاتصال بالخادم. تحقق من الشبكة وحاول مرة أخرى.";
  return res.ok ? null : "تعذّر تسجيل الجهاز. حاول مرة أخرى.";
}

async function subscribe(reg: ServiceWorkerRegistration, key: Uint8Array<ArrayBuffer>) {
  const now = await reg.pushManager.getSubscription();
  // اشتراك بمفتاح قديم لا تصله إشعارات الخادم؛ يُستبدل
  const old = now?.options.applicationServerKey;
  if (now && (!old || new Uint8Array(old).every((b, i) => b === key[i]))) return now;
  await now?.unsubscribe();
  const run = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    return await run();
  } catch (e) {
    if ((e as Error).name !== "AbortError") throw e;
    await new Promise((r) => setTimeout(r, 1500)); // خدمة المتصفح تتعثر أحيانًا أول مرة
    return run();
  }
}

/** يرسل إشعارًا تجريبيًا لأجهزة المستخدم ويقول ما حدث فعلًا */
export async function sendTestPush() {
  const r = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
  if (r?.ok) return toast("أُرسل إشعار تجريبي، سيظهر خلال لحظات");
  toast(
    !r
      ? "تعذّر الاتصال. تحقق من الشبكة."
      : r.status === 500
        ? "مفتاحا الإشعارات على الخادم غير متطابقين أو أحدهما غير صحيح. أضفهما من جديد معًا."
        : r.status === 502
          ? "لم يصل الإشعار إلى جهازك. أوقف الإشعارات على هذا الجهاز ثم فعّلها من جديد."
          : "إشعارات الجوال غير متاحة حاليًا.",
    "bad",
  );
}
export const TEST_ACTION = { label: "جرّبها الآن", run: () => void sendTestPush() };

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
          {mode === "push" ? (
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-white">
              <BellRing className="size-6 text-b-600" />
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- أيقونة جاهزة بمقاسها، لا تحتاج تحسينًا
            <img src="/icons/icon-192.png?v=2" alt="" width={48} height={48} className="size-12 shrink-0" />
          )}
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
                    else {
                      setMode(null);
                      toast("تم تفعيل الإشعارات على هذا الجهاز", "ok", TEST_ACTION);
                    }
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
