"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, fmtMonth } from "@/lib/format";
import { href, type Params } from "@/lib/href";
import { useNav } from "../filters";

/** التنقل بين الشهور: سهمان وقائمة. لا يتجاوز آخر شهر مسموح */
export function MonthNav({ base, params = {}, month, months, last }: { base: string; params?: Params; month: string; months: string[]; last: string }) {
  const { value, go } = useNav(month);
  const to = (m: string) => go(m, href(base, { ...params, month: m === last ? undefined : m }));
  const list = [...new Set([...months, value, month])].filter((m) => m <= last).sort().reverse();
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line-2 bg-surface p-1" role="group" aria-label="الشهر">
      <button type="button" className="icon-btn !size-9 shrink-0" aria-label="الشهر السابق" onClick={() => to(addMonths(value, -1))}>
        <ChevronRight className="size-5" />
      </button>
      <select value={value} aria-label="اختر الشهر" onChange={(e) => to(e.target.value)} className="h-9 min-w-0 flex-1 cursor-pointer appearance-none rounded-lg bg-transparent px-2 text-center font-bold [text-align-last:center] hover:bg-surface-2 sm:w-36">
        {list.map((m) => (
          <option key={m} value={m}>
            {fmtMonth(m)}
          </option>
        ))}
      </select>
      <button type="button" className="icon-btn !size-9 shrink-0" aria-label="الشهر التالي" disabled={value >= last} onClick={() => to(addMonths(value, 1))}>
        <ChevronLeft className="size-5" />
      </button>
    </div>
  );
}
