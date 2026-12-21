"use client";

import { useState } from "react";
import { fmtCompact, fmtNum } from "@/lib/format";

export interface Series {
  key: string;
  label: string;
  /** لون من لوحة مُختبَرة لعمى الألوان */
  color: string;
}
export const C_IN = "#5146e1";
export const C_OUT = "#e0762f";

const nice = (max: number) => {
  if (max <= 0) return 1000;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((x) => x >= max)!;
};

/**
 * أعمدة شهرية لسلسلة أو سلسلتين على محور واحد. الزمن من اليمين، فالأحدث على اليسار.
 * المرور أو اللمس أو Tab على الشهر يُظهر القيم كاملة، ونسخة جدولية لقارئات الشاشة.
 */
export function ColumnChart({ data, series, height = 220 }: { data: { label: string; full: string; partial?: boolean; values: Record<string, number> }[]; series: Series[]; height?: number }) {
  const [on, setOn] = useState<number | null>(null);
  const max = nice(Math.max(0, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0))));
  const ticks = [1, 0.5, 0];
  const dense = data.length > 7;
  return (
    <figure className="relative">
      {series.length > 1 && (
        <figcaption className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-2">
              <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </figcaption>
      )}
      <div className="flex gap-2" aria-hidden onMouseLeave={() => setOn(null)}>
        <div className="num relative w-11 shrink-0 text-[11px] text-ink-3" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="absolute end-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${(1 - t) * 100}%` }}>
              {fmtCompact(max * t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {ticks.map((t) => (
              <span key={t} className={`absolute inset-x-0 h-px ${t ? "bg-line" : "bg-line-2"}`} style={{ top: `${(1 - t) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex">
              {data.map((d, i) => (
                <div
                  key={d.full}
                  className={`relative min-w-0 flex-1 rounded-t-lg transition-colors ${on === i ? "bg-b-50" : ""}`}
                  onMouseEnter={() => setOn(i)}
                  onTouchStart={() => setOn(on === i ? null : i)}
                >
                  <div className="flex h-full items-end justify-center gap-0.5 px-[14%]">
                  {series.map((s) => {
                    const v = d.values[s.key] ?? 0;
                    return (
                      <div
                        key={s.key}
                        className="grow-y w-full max-w-7 rounded-t-[4px]"
                        style={{ height: v > 0 ? `max(3px, ${(v / max) * 100}%)` : 0, background: s.color, opacity: d.partial ? 0.55 : 1, animationDelay: `${i * 35}ms`, transition: "height 0.5s var(--ease-out-soft)" }}
                      />
                    );
                  })}
                  </div>
                  {on === i && (
                    <div
                      className={`pointer-events-none absolute bottom-full z-10 mb-1 min-w-36 rounded-xl bg-navy px-3 py-2.5 text-xs text-white shadow-[var(--shadow-pop)] animate-fade ${i < data.length / 3 ? "start-0" : i >= (data.length * 2) / 3 ? "end-0" : "start-1/2 translate-x-1/2"}`}
                      style={{ bottom: "auto", top: 0 }}
                    >
                      <p className="mb-1.5 font-bold whitespace-nowrap">
                        {d.full}
                        {d.partial && " (جارٍ)"}
                      </p>
                      {series.map((s) => (
                        <p key={s.key} className="flex items-center justify-between gap-4 whitespace-nowrap leading-5">
                          <span className="flex items-center gap-1.5 text-b-100">
                            <span className="size-2 rounded-[2px]" style={{ background: s.color }} /> {s.label}
                          </span>
                          <b className="num">{fmtNum(d.values[s.key] ?? 0)}</b>
                        </p>
                      ))}
                      {series.length === 2 && (
                        <p className="mt-1 flex justify-between gap-4 border-t border-white/15 pt-1 leading-5">
                          <span className="text-b-100">الصافي</span>
                          <b className="num">{fmtNum((d.values[series[0].key] ?? 0) - (d.values[series[1].key] ?? 0))}</b>
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex">
            {data.map((d, i) => (
              <span key={d.full} className={`min-w-0 flex-1 text-center text-[11px] sm:text-xs ${on === i ? "font-bold text-ink" : "text-ink-3"}`}>
                <span className={`inline-block w-0 whitespace-nowrap ${dense && (data.length - 1 - i) % 2 ? "max-sm:invisible" : ""}`}>
                  <span className="relative -start-5 inline-block w-10 text-center">{d.label}</span>
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="sr-only">
      <table>
        <thead>
          <tr>
            <th>الشهر</th>
            {series.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.full}>
              <td>{d.full}</td>
              {series.map((s) => (
                <td key={s.key}>{fmtNum(d.values[s.key] ?? 0)} ج.م</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

/** أشرطة أفقية بلون واحد: الطول هو المقارنة، والاسم والقيمة مكتوبان */
export function HBars({ rows, color = C_IN }: { rows: { label: string; value: number; hint?: string }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="space-y-4">
      {rows.map((r, i) => (
        <li key={r.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold">
              {r.label}
              {r.hint && <span className="ms-2 text-[13px] font-normal text-ink-3 print:hidden">{r.hint}</span>}
            </span>
            <span className="num shrink-0">
              <b>{fmtNum(r.value)}</b>
              <span className="ms-1 text-xs text-ink-3">ج.م</span>
              {total > 0 && <span className="ms-2 inline-block w-9 text-end text-xs text-ink-3 print:hidden">{fmtNum((r.value / total) * 100)}٪</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface-2">
            <div className="grow-x h-2 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color, animationDelay: `${i * 60}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
