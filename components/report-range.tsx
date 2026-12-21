"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { validDate } from "@/lib/format";
import { useProgress } from "./progress-bar";

/** تاريخا الفترة المخصصة: يُطبَّقان عند اكتمال أي منهما */
export function ReportRange({ from, to, today, params }: { from?: string; to?: string; today: string; params: Record<string, string | undefined> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [v, setV] = useState({ from: from ?? "", to: to ?? "" });
  useProgress(pending);
  const change = (patch: Partial<typeof v>) => {
    const n = { ...v, ...patch };
    setV(n);
    if ((n.from && !validDate(n.from)) || (n.to && !validDate(n.to)) || (n.from + n.to).startsWith("0")) return;
    const q = new URLSearchParams(Object.entries({ ...params, period: "custom", from: n.from, to: n.to }).filter(([, x]) => x) as [string, string][]);
    start(() => router.replace(`/reports?${q}`, { scroll: false }));
  };
  const bad = v.from && v.to && v.from > v.to;
  return (
    <div className="grid grid-cols-2 gap-3 animate-rise sm:flex sm:items-end">
      <label className="min-w-0 text-[13px] font-semibold text-ink-2">
        من تاريخ
        <input type="date" value={v.from} max={v.to || undefined} onChange={(e) => change({ from: e.target.value })} className="field-input mt-1 sm:w-44" />
      </label>
      <label className="min-w-0 text-[13px] font-semibold text-ink-2">
        إلى تاريخ
        <input type="date" value={v.to} min={v.from || undefined} max={`${today.slice(0, 4)}-12-31`} onChange={(e) => change({ to: e.target.value })} className="field-input mt-1 sm:w-44" />
      </label>
      {(bad || (!v.from && !v.to)) && <p className="col-span-2 text-[13px] text-ink-3 sm:pb-3">{bad ? "تاريخ البداية بعد النهاية؛ عكسناهما لك." : "اختر تاريخ البداية أو النهاية."}</p>}
    </div>
  );
}
