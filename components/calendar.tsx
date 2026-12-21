"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { addMonths, diffDays, fmtDate, fmtMonth, fmtNum, fmtTime, fmtWeekday, monthOf } from "@/lib/format";
import type { Appointment, Task } from "@/lib/types";
import { DeleteButton } from "./delete-button";
import { openForm } from "./form-host";

export type CalEvent = { date: string; client: string } & ({ kind: "appt"; appt: Appointment } | { kind: "task"; task: Task });
const WEEK = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
const SHORT = ["س", "ح", "ن", "ث", "ر", "خ", "ج"];

/** التقويم: اختيار اليوم فوري على الجهاز، والتنقل بين الشهور عبر الرابط */
export function Calendar({ ym, today, initial, events }: { ym: string; today: string; initial: string; events: CalEvent[] }) {
  const [sel, setSel] = useState(initial);
  const [y, m] = ym.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 1) % 7; // الأسبوع يبدأ السبت
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const by = new Map<string, CalEvent[]>();
  for (const e of events) by.set(e.date, [...(by.get(e.date) ?? []), e]);
  const list = by.get(sel) ?? [];
  const pick = (date: string) => {
    setSel(date);
    window.history.replaceState(null, "", `/calendar?m=${ym}&day=${date}`);
  };
  const add = () => openForm({ kind: "appointment", defaults: { date: sel } });

  return (
    <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="card p-3 md:p-5" aria-label={fmtMonth(ym)}>
        <div className="mb-3 flex items-center gap-1 md:mb-4">
          <h2 className="flex-1 ps-1 text-lg font-bold">{fmtMonth(ym)}</h2>
          {ym !== monthOf(today) && (
            <Link href="/calendar" className="btn btn-soft btn-sm">
              اليوم
            </Link>
          )}
          <Link href={`/calendar?m=${addMonths(ym, -1)}`} className="icon-btn" aria-label={`الشهر السابق: ${fmtMonth(addMonths(ym, -1))}`}>
            <ChevronRight className="size-5" />
          </Link>
          <Link href={`/calendar?m=${addMonths(ym, 1)}`} className="icon-btn" aria-label={`الشهر التالي: ${fmtMonth(addMonths(ym, 1))}`}>
            <ChevronLeft className="size-5" />
          </Link>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-bold text-ink-3">
          {WEEK.map((w, i) => (
            <span key={w} className="py-2">
              <span className="max-sm:hidden">{w}</span>
              <span className="sm:hidden" aria-label={w}>
                {SHORT[i]}
              </span>
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1 animate-fade md:gap-1.5">
          {cells.map((date, i) => {
            if (!date) return <span key={i} className="rounded-xl bg-page/50 max-md:hidden" />;
            const ev = by.get(date) ?? [];
            const on = date === sel;
            const now = date === today;
            return (
              <button
                key={date}
                type="button"
                onClick={() => pick(date)}
                onDoubleClick={add}
                aria-pressed={on}
                aria-label={`${fmtWeekday(date)} ${fmtDate(date)}${ev.length ? `، ${fmtNum(ev.length)} في هذا اليوم` : ""}`}
                className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border text-sm transition duration-150 max-md:aspect-square md:h-[104px] md:items-stretch md:justify-start md:p-1.5 ${on ? "border-[color:var(--color-b-600)] bg-b-50 ring-1 ring-b-600" : "border-transparent hover:bg-page md:border-line"}`}
              >
                <span className={`num grid size-7 shrink-0 place-items-center rounded-full ${now ? "bg-b-600 font-bold text-white" : on ? "font-bold text-b-700" : ""}`}>{fmtNum(Number(date.slice(8)))}</span>
                <span className="flex h-1.5 gap-0.5 md:hidden">
                  {ev.slice(0, 3).map((e, j) => (
                    <span key={j} className={`size-1.5 rounded-full ${e.kind === "appt" ? "bg-b-600" : e.date < today ? "bg-bad" : "bg-warn"}`} />
                  ))}
                </span>
                <span className="hidden min-w-0 flex-col gap-0.5 md:flex">
                  {ev.slice(0, 2).map((e, j) => (
                    <span key={j} className={`truncate rounded-md px-1.5 py-0.5 text-start text-[11px] leading-4 font-semibold ${e.kind === "appt" ? "bg-b-100 text-b-800" : e.date < today ? "bg-bad-bg text-bad-ink" : "bg-warn-bg text-warn-ink"}`}>
                      {e.kind === "appt" ? e.appt.title : e.task.title}
                    </span>
                  ))}
                  {ev.length > 2 && <span className="px-1.5 text-start text-[11px] text-ink-3">+{fmtNum(ev.length - 2)} أخرى</span>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
          {[
            ["bg-b-600", "موعد"],
            ["bg-warn", "تسليم مهمة"],
            ["bg-bad", "تسليم متأخر"],
          ].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${c}`} /> {l}
            </span>
          ))}
        </p>
      </section>

      <section className="card overflow-hidden xl:sticky xl:top-8" aria-live="polite">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
          <div>
            <h2 className="font-bold">
              {sel === today ? "اليوم، " : ""}
              {fmtWeekday(sel)}
            </h2>
            <p className="text-[13px] text-ink-3">{fmtDate(sel)}</p>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={add}>
            <Plus className="size-4" aria-hidden /> موعد
          </button>
        </div>
        {list.length ? (
          <ul key={sel} className="stagger divide-y divide-line">
            {list.map((e) =>
              e.kind === "appt" ? (
                <li key={e.appt.id} data-row={e.appt.id} className="transition duration-300 data-[leaving=true]:opacity-0">
                  <div className="flex items-start gap-3 py-3 pe-2 ps-4 md:ps-5">
                    <span className="num mt-0.5 grid h-9 w-[74px] shrink-0 place-items-center rounded-lg bg-b-50 text-[13px] font-bold text-b-700">{fmtTime(e.appt.starts_at)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-words">{e.appt.title}</p>
                      {e.client && <p className="truncate text-[13px] text-ink-3">{e.client}</p>}
                      {e.appt.notes && <p className="mt-0.5 text-[13px] leading-6 break-words whitespace-pre-line text-ink-2">{e.appt.notes}</p>}
                    </div>
                    <span className="flex">
                      <button type="button" className="icon-btn !size-9" aria-label="تعديل الموعد" onClick={() => openForm({ kind: "appointment", item: e.appt })}>
                        <Pencil className="size-4" />
                      </button>
                      <DeleteButton kind="appointment" id={e.appt.id} title="حذف الموعد؟" text={`سيُحذف موعد «${e.appt.title}».`} />
                    </span>
                  </div>
                </li>
              ) : (
                <li key={e.task.id}>
                  <button type="button" onClick={() => openForm({ kind: "task", item: e.task })} className="flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-page md:px-5">
                    <span className={`mt-0.5 grid h-9 w-[74px] shrink-0 place-items-center rounded-lg text-[13px] font-bold ${e.date < today ? "bg-bad-bg text-bad-ink" : "bg-warn-bg text-warn-ink"}`}>{e.date < today ? "متأخرة" : "تسليم"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold break-words">{e.task.title}</span>
                      <span className="block truncate text-[13px] text-ink-3">{e.client}</span>
                    </span>
                    <span className={`badge ${STATUS_COLORS[e.task.status]}`}>{STATUS_LABELS[e.task.status]}</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        ) : (
          <div className="flex flex-col items-center px-5 py-10 text-center">
            <CalendarDays className="size-8 text-line-2" aria-hidden />
            <p className="mt-2 text-sm text-ink-3">{diffDays(sel, today) < 0 ? "لم يكن هناك شيء في هذا اليوم." : "لا شيء في هذا اليوم."}</p>
          </div>
        )}
      </section>
    </div>
  );
}
