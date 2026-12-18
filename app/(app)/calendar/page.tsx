import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getData } from "@/lib/data";
import { formOpts } from "@/lib/view";
import { addMonths, fmtMonth, fmtNum, fmtTime, monthOf, toCairoDate } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { DeleteButton } from "@/components/delete-button";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "التقويم" };

const WEEK = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; day?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : monthOf(d.today);
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 1) % 7; // الأسبوع يبدأ السبت
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`)];
  const sel = sp.day && sp.day.startsWith(ym) ? sp.day : ym === monthOf(d.today) ? d.today : `${ym}-01`;

  const events = new Map<string, { kind: "appt" | "task"; title: string; time?: string; id: string }[]>();
  const add = (date: string, e: { kind: "appt" | "task"; title: string; time?: string; id: string }) => events.set(date, [...(events.get(date) ?? []), e]);
  for (const a of d.appointments) add(toCairoDate(a.starts_at), { kind: "appt", title: a.title, time: fmtTime(a.starts_at), id: a.id });
  for (const t of d.tasks) if (t.due_date && t.status !== "done") add(t.due_date, { kind: "task", title: t.title, id: t.id });
  const selEvents = events.get(sel) ?? [];

  return (
    <>
      <PageHeader title="التقويم" subtitle="المواعيد ومواعيد تسليم المهام في مكان واحد." actions={<AddButton kind="appointment" clients={formOpts(d).clients} today={sel} />} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="card p-4 md:p-5">
          <div className="mb-4 flex items-center justify-between">
            <Link href={`/calendar?m=${addMonths(ym, -1)}`} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="الشهر السابق">
              <ChevronRight className="size-5" />
            </Link>
            <h2 className="text-lg font-bold">{fmtMonth(ym)}</h2>
            <Link href={`/calendar?m=${addMonths(ym, 1)}`} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="الشهر التالي">
              <ChevronLeft className="size-5" />
            </Link>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink-3">
            {WEEK.map((w) => (
              <span key={w} className="py-2">
                <span className="hidden sm:inline">{w}</span>
                <span className="sm:hidden">{w.slice(0, 2)}</span>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((date, i) => {
              if (!date) return <span key={i} />;
              const ev = events.get(date) ?? [];
              const isToday = date === d.today;
              const isSel = date === sel;
              return (
                <Link
                  key={date}
                  href={`/calendar?m=${ym}&day=${date}`}
                  scroll={false}
                  aria-current={isSel ? "date" : undefined}
                  className={`flex aspect-square flex-col items-center justify-start rounded-xl p-1 text-sm transition sm:aspect-auto sm:h-20 sm:items-start sm:p-2 ${isSel ? "bg-b-600 text-white" : isToday ? "bg-b-50 font-bold text-b-700" : "hover:bg-surface-2"}`}
                >
                  <span className="num">{fmtNum(Number(date.slice(8)))}</span>
                  <span className="mt-auto flex gap-0.5">
                    {ev.slice(0, 3).map((e, j) => (
                      <span key={j} className={`size-1.5 rounded-full ${e.kind === "appt" ? (isSel ? "bg-spark" : "bg-b-600") : isSel ? "bg-white" : "bg-warn"}`} />
                    ))}
                  </span>
                </Link>
              );
            })}
          </div>
          <p className="mt-3 flex gap-4 text-xs text-ink-3">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-b-600" /> موعد
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-warn" /> تسليم مهمة
            </span>
          </p>
        </div>
        <div className="card p-5">
          <h2 className="mb-4 text-lg font-bold">{new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${sel}T12:00:00Z`))}</h2>
          {selEvents.length ? (
            <ul className="space-y-3">
              {selEvents.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  <span className={`num grid h-10 w-16 shrink-0 place-items-center rounded-lg text-xs font-bold ${e.kind === "appt" ? "bg-b-50 text-b-700" : "bg-warn-bg text-warn-ink"}`}>{e.time ?? "تسليم"}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{e.title}</span>
                  {e.kind === "appt" && <DeleteButton kind="appointment" id={e.id} title="حذف الموعد؟" text={`سيُحذف موعد «${e.title}».`} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-3">لا شيء في هذا اليوم.</p>
          )}
        </div>
      </div>
    </>
  );
}
