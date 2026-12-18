"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type T = { id: number; text: string; tone: "ok" | "bad" };

/** toast("تم الحفظ") من أي مكون؛ يظهر أسفل الشاشة ويختفي وحده */
export function toast(text: string, tone: "ok" | "bad" = "ok") {
  window.dispatchEvent(new CustomEvent("eb:toast", { detail: { text, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    const add = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; tone: "ok" | "bad" }>).detail;
      const id = Date.now() + Math.random();
      setItems((x) => [...x.slice(-2), { id, ...d }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), d.tone === "bad" ? 6000 : 3500);
    };
    window.addEventListener("eb:toast", add);
    return () => window.removeEventListener("eb:toast", add);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-[var(--shadow-pop)] animate-rise ${t.tone === "ok" ? "bg-navy text-white" : "bg-bad text-white"}`}>
          {t.tone === "ok" ? <CheckCircle2 className="size-4 text-spark" /> : <AlertCircle className="size-4" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** يعرض رسالة مرة واحدة عند فتح الصفحة (مثلًا بعد تحويل) */
export function ToastOnLoad({ text }: { text: string }) {
  useEffect(() => {
    const t = setTimeout(() => toast(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  return null;
}
