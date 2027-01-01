"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useTransition, type MouseEvent } from "react";
import { useProgress } from "./progress-bar";
import { fmtNum } from "@/lib/format";

export type Params = Record<string, string | undefined>;
export const href = (base: string, p: Params) => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return q ? `${base}?${q}` : base;
};
const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** تنقل يبقي الصفحة ظاهرة حتى تصل الجديدة، ويُظهر الاختيار فورًا */
export function useNav(current: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, set] = useOptimistic(current);
  useProgress(pending);
  const go = (v: string, to: string) =>
    start(() => {
      set(v);
      router.push(to, { scroll: false });
    });
  return { value, go, pending };
}

/** شرائح تصفية تعتمد على الرابط؛ الشريحة تتلوّن لحظة الضغط */
export function FilterChips({ base, params, name, options, current, label }: { base: string; params: Params; name: string; options: [string, string][]; current: string; label: string }) {
  const { value, go } = useNav(current);
  const row = useRef<HTMLDivElement>(null);
  // على الجوال: الشريحة المختارة ظاهرة دائمًا حتى لو كانت آخر الصف
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-current="true"]');
    const box = row.current;
    if (!el || !box || box.scrollWidth <= box.clientWidth) return;
    const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2), behavior: "smooth" });
  }, [value]);
  return (
    <div ref={row} className="scroll-row" role="group" aria-label={label}>
      {options.map(([v, l]) => {
        const to = href(base, { ...params, [name]: v, limit: undefined });
        return (
          <Link
            key={v}
            href={to}
            scroll={false}
            aria-current={value === v ? "true" : undefined}
            className="chip"
            onClick={(e) => {
              if (!plain(e)) return;
              e.preventDefault();
              if (v !== value) go(v, to);
            }}
          >
            {l}
          </Link>
        );
      })}
    </div>
  );
}

/** أزرار متلاصقة لاختيار واحد (طريقة العرض مثلًا) */
export function Segmented({ base, params, name, options, current, label }: { base: string; params: Params; name: string; options: { value: string; label: string; icon?: React.ReactNode }[]; current: string; label: string }) {
  const { value, go } = useNav(current);
  return (
    <div className="flex shrink-0 rounded-xl border border-line-2 bg-surface p-1" role="group" aria-label={label}>
      {options.map((o) => {
        const to = href(base, { ...params, [name]: o.value, limit: undefined });
        return (
          <Link
            key={o.value}
            href={to}
            scroll={false}
            aria-current={value === o.value ? "true" : undefined}
            className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition duration-200 ${value === o.value ? "bg-b-600 text-white" : "text-ink-2 hover:bg-surface-2"}`}
            onClick={(e) => {
              if (!plain(e)) return;
              e.preventDefault();
              if (o.value !== value) go(o.value, to);
            }}
          >
            {o.icon}
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}

/** قائمة تصفية تُطبَّق بمجرد الاختيار */
export function NavSelect({ base, params, name, value: current, options, label, className = "" }: { base: string; params: Params; name: string; value: string; options: [string, string][]; label: string; className?: string }) {
  const { value, go, pending } = useNav(current);
  return (
    <select
      value={value}
      aria-label={label}
      aria-busy={pending}
      className={`field-input field-pill min-w-0 ${value && value !== "all" ? "!border-[color:var(--color-b-400)] bg-b-50 font-semibold text-b-700" : ""} ${className}`}
      onChange={(e) => go(e.target.value, href(base, { ...params, [name]: e.target.value || undefined, limit: undefined }))}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function LoadMore({ base, params, shown, total, step = 50 }: { base: string; params: Params; shown: number; total: number; step?: number }) {
  const { go, pending } = useNav("");
  if (shown >= total) return null;
  const to = href(base, { ...params, limit: String(shown + step) });
  return (
    <div className="border-t border-line p-3 text-center">
      <Link
        href={to}
        scroll={false}
        prefetch={false}
        className="btn btn-secondary btn-sm"
        aria-busy={pending}
        onClick={(e) => {
          if (!plain(e)) return;
          e.preventDefault();
          if (!pending) go("", to);
        }}
      >
        {pending ? "جارٍ التحميل…" : `عرض المزيد (${fmtNum(total - shown)})`}
      </Link>
    </div>
  );
}
