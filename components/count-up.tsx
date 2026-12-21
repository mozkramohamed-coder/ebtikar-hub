"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fmtNum } from "@/lib/format";

let hydrated = false;
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** رقم يتحرك إلى قيمته عند التنقل أو التغيير. أول تحميل يظهر بقيمته النهائية مباشرة (بلا وميض). */
export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);
  useIso(() => {
    const first = from.current === null;
    const start = first ? 0 : from.current!;
    from.current = value;
    if ((first && !hydrated) || start === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      hydrated = true;
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    setShown(start);
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 650);
      const v = start + (value - start) * (1 - Math.pow(1 - k, 4));
      setShown(k === 1 ? value : digits ? v : Math.round(v));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // إن كانت الصفحة في الخلفية تتوقف الإطارات؛ نضمن القيمة الصحيحة
    const safety = setTimeout(() => setShown(value), 1200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(safety);
    };
  }, [value, digits]);
  if (shown === value) return <>{fmtNum(value, digits)}</>;
  // أثناء العدّ يُحجز عرض الرقم النهائي، فلا تهتز الوحدة المجاورة له
  return (
    <span className="inline-grid justify-items-end">
      <span className="invisible col-start-1 row-start-1">{fmtNum(value, digits)}</span>
      <span className="col-start-1 row-start-1 w-0 min-w-full whitespace-nowrap">{fmtNum(shown, digits)}</span>
    </span>
  );
}

/** مبلغ كبير بوحدة أصغر، فلا ينكسر على سطرين في الجوال */
export function Amount({ n }: { n: number }) {
  return (
    <>
      <CountUp value={Math.round(n * 100) / 100} digits={Number.isInteger(n) ? 0 : 2} />
      <span className="ms-1 text-[0.62em] font-semibold text-ink-3">ج.م</span>
    </>
  );
}
