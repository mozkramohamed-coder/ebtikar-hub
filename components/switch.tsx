"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** سطر فيه عنوان وشرح ومفتاح تشغيل؛ السطر كله قابل للضغط */
export function Switch({ on, onChange, label, hint, icon: Icon, lead, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode; icon?: LucideIcon; lead?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 py-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      {Icon && <Icon className="mt-0.5 size-5 shrink-0 text-b-600" aria-hidden />}
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{label}</span>
        {hint && <span className="block text-sm text-ink-3">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-b-600" : "bg-line-2"} peer-focus-visible:ring-4 peer-focus-visible:ring-b-100`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "start-[22px]" : "start-0.5"}`} />
      </span>
    </label>
  );
}
