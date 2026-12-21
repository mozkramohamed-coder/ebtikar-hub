"use client";

import { useEffect, useSyncExternalStore } from "react";

let n = 0;
const subs = new Set<() => void>();
const bump = (d: number) => {
  n += d;
  subs.forEach((f) => f());
};

/** أي تنقل داخل الصفحة نفسها (تصفية أو بحث) يُظهر شريطًا رفيعًا أعلى الشاشة حتى يصل الجديد */
export function useProgress(pending: boolean) {
  useEffect(() => {
    if (!pending) return;
    bump(1);
    return () => bump(-1);
  }, [pending]);
}

export function ProgressBar() {
  const on = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => n > 0,
    () => false,
  );
  return (
    <div aria-hidden className={`no-print pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] transition-opacity duration-300 ${on ? "opacity-100" : "opacity-0"}`}>
      {on && <div className="h-full origin-right bg-b-600" style={{ animation: "progress 6s var(--ease-out-soft) forwards" }} />}
    </div>
  );
}
