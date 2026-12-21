"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

const STALE = 5 * 60_000;

/** يحدّث البيانات عند العودة للتطبيق بعد غياب، وينبّه عند انقطاع الاتصال */
export function KeepFresh() {
  const router = useRouter();
  const [off, setOff] = useState(false);
  useEffect(() => {
    let hiddenAt = 0;
    const vis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE && navigator.onLine && !document.querySelector("dialog[open]")) router.refresh();
    };
    const down = () => setOff(true);
    const up = () => {
      setOff(false);
      router.refresh();
    };
    if (!navigator.onLine) setOff(true);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("offline", down);
      window.removeEventListener("online", up);
    };
  }, [router]);
  if (!off) return null;
  return (
    <div role="status" className="no-print flex items-center justify-center gap-2 bg-warn-bg px-4 py-2 text-sm font-semibold text-warn-ink animate-fade">
      <WifiOff className="size-4 shrink-0" aria-hidden /> لا يوجد اتصال بالإنترنت. ما تراه قد لا يكون الأحدث، ولن يُحفظ أي تعديل حتى يعود الاتصال.
    </div>
  );
}
