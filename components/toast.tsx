"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

type Tone = "ok" | "bad";
interface T {
  id: number;
  text: string;
  tone: Tone;
  leaving?: boolean;
  /** ms: مدة أطول لزر «تراجع» عن خطوة كبيرة */
  action?: { label: string; run: () => void; ms?: number };
}

/** toast("تم الحفظ") من أي مكون؛ يظهر أسفل الشاشة ويختفي وحده. يقبل زر «تراجع». */
export function toast(text: string, tone: Tone = "ok", action?: T["action"]) {
  window.dispatchEvent(new CustomEvent("eb:toast", { detail: { text, tone, action } }));
}

let seq = 0;
export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  const drop = (id: number) => {
    setItems((x) => x.map((i) => (i.id === id ? { ...i, leaving: true } : i)));
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 200);
  };
  useEffect(() => {
    const add = (e: Event) => {
      const d = (e as CustomEvent<Omit<T, "id">>).detail;
      const id = ++seq;
      setItems((x) => [...x.slice(-2), { id, ...d }]);
      setTimeout(() => drop(id), d.action?.ms ?? (d.tone === "bad" || d.action ? 6000 : 3200));
    };
    window.addEventListener("eb:toast", add);
    return () => window.removeEventListener("eb:toast", add);
  }, []);
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" role="status" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          style={{ animation: t.leaving ? "toast-out 0.2s ease-in forwards" : "toast-in 0.35s var(--ease-out-soft)" }}
          className={`pointer-events-auto flex min-h-12 max-w-full items-center gap-2.5 rounded-2xl py-2 pe-2 ps-4 text-sm font-semibold text-white shadow-[var(--shadow-pop)] ${t.tone === "ok" ? "bg-navy" : "bg-bad-ink"}`}
        >
          {t.tone === "ok" ? <CheckCircle2 className="size-5 shrink-0 text-spark" aria-hidden /> : <AlertCircle className="size-5 shrink-0" aria-hidden />}
          <span className="min-w-0">{t.text}</span>
          {t.action && (
            <button
              className="ms-1 rounded-lg px-2.5 py-1.5 text-spark transition hover:bg-white/10"
              onClick={() => {
                t.action!.run();
                drop(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="grid size-8 shrink-0 place-items-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="إغلاق" onClick={() => drop(t.id)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

/** يعرض رسالة مرة واحدة عند فتح الصفحة (مثلًا بعد تحويل) ثم ينظّف الرابط */
export function ToastOnLoad({ text }: { text: string }) {
  useEffect(() => {
    const t = setTimeout(() => {
      toast(text);
      const u = new URL(window.location.href);
      u.searchParams.delete("toast");
      window.history.replaceState(null, "", u);
    }, 300);
    return () => clearTimeout(t);
  }, [text]);
  return null;
}
