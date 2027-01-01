"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "./toast";

const STALE = 5 * 60_000;
const PULSE = 30_000;
/** ما يفعله الطرف الآخر ويستحق تنبيهًا فوق الصفحة المفتوحة */
const LIVE = new Set(["delivery", "request", "assigned", "returned", "approved", "strategy", "job", "invite", "team"]);

/**
 * الصفحة المفتوحة تتابع ما يفعله الطرف الآخر: موظف يسلّم فتنتقل مهمته أمامك، أو مدير يعتمد فيراها الموظف.
 * ويحدّث البيانات عند العودة بعد غياب، وينبّه عند انقطاع الاتصال.
 */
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
  useEffect(() => {
    let last: string | null | undefined;
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden || !navigator.onLine) return;
      busy = true;
      try {
        const r = await fetch("/api/pulse", { cache: "no-store" });
        if (!r.ok || r.redirected) return;
        const n = (await r.json()) as { id: string | null; kind?: string; title?: string; url?: string };
        if (last === undefined) last = n.id;
        // نافذة مفتوحة: ننتظر إغلاقها حتى لا يتغيّر ما يعمل عليه المستخدم
        else if (n.id !== last && !document.querySelector("dialog[open]")) {
          last = n.id;
          router.refresh();
          if (n.title && n.kind && LIVE.has(n.kind)) toast(n.title, "ok", { label: "عرض", run: () => router.push(n.url ?? "/notifications") });
        }
      } catch {
        // انقطاع عابر؛ المحاولة التالية بعد قليل
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(tick, PULSE);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);
  if (!off) return null;
  return (
    <div role="status" className="no-print flex items-center justify-center gap-2 bg-warn-bg px-4 py-2 text-sm font-semibold text-warn-ink animate-fade">
      <WifiOff className="size-4 shrink-0" aria-hidden /> لا يوجد اتصال بالإنترنت. ما تراه قد لا يكون الأحدث، ولن يُحفظ أي تعديل حتى يعود الاتصال.
    </div>
  );
}
