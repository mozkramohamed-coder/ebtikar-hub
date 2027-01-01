import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ArrowRight, CalendarClock, CheckCircle2, ChevronLeft, Target } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { myStrategies, myTask, requireEmployee } from "@/lib/employee";
import { diffDays, fmtDate, fmtDateFull, fmtNum, toCairoDate, todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DeliveryCard } from "@/components/delivery-card";
import { StartButton, WorkForm } from "@/components/employee/work-form";
import { RichText } from "@/components/rich-text";
import { Badge } from "@/components/ui";

export const metadata = { title: "تفاصيل المهمة" };

function dueText(due: string, today: string): [string, string] {
  const n = diffDays(due, today);
  if (n < 0) return [`متأخرة ${count(-n, "day")}`, "bg-bad-bg text-bad-ink"];
  if (n === 0) return ["التسليم اليوم", "bg-warn-bg text-warn-ink"];
  if (n === 1) return ["التسليم غدًا", "bg-warn-bg text-warn-ink"];
  return [`بعد ${count(n, "day")}`, "bg-b-50 text-b-700"];
}

export default async function MyTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, t] = await Promise.all([requireEmployee(), params.then((p) => myTask(p.id))]);
  if (!t) notFound();
  const strategy = t.clientId ? (await myStrategies()).some((s) => s.client_id === t.clientId) : false;
  if (!t.seen) after(async () => void (await supabaseAdmin().from("task_assignments").update({ seen_at: new Date().toISOString() }).eq("task_id", t.id).eq("member_id", me.id).is("seen_at", null)));
  const done = t.status === "done";
  const due = t.due_date && !done && t.status !== "review" ? dueText(t.due_date, todayCairo()) : null;
  const last = t.deliveries[0];

  return (
    <>
      <Link href="/my" className="mb-3 inline-flex h-9 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-b-700">
        <ArrowRight className="size-4" aria-hidden /> مهامي
      </Link>
      <h1 className="text-2xl leading-snug font-bold break-words md:text-[28px]">{t.title}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-3">
        <Badge className={STATUS_COLORS[t.status]}>{STATUS_LABELS[t.status]}</Badge>
        <span>{typeLabel(t.type)}</span>
        {t.client && <span className="max-w-full truncate font-semibold text-ink-2">{t.client}</span>}
      </div>

      <div className="stagger mt-5 space-y-4">
        {t.returned && last?.feedback && (
          <section className="rounded-2xl bg-warn-bg p-4 text-warn-ink sm:p-5">
            <h2 className="font-bold">المطلوب تعديله</h2>
            <RichText text={last.feedback} className="mt-1" />
          </section>
        )}

        <section className="card divide-y divide-line">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 sm:px-5">
            <CalendarClock className="size-6 shrink-0 text-b-600" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-ink-3">موعد التسليم</p>
              <p className="font-bold">{t.due_date ? fmtDateFull(t.due_date) : "غير محدد"}</p>
            </div>
            {due && <Badge className={`!h-8 !px-3 !text-sm ${due[1]}`}>{due[0]}</Badge>}
          </div>
          <div className="p-4 sm:px-5">
            <h2 className="mb-1 font-bold">المطلوب</h2>
            {t.brief ? <RichText text={t.brief} className="text-ink-2" /> : <p className="text-sm text-ink-3">لا توجد تعليمات مكتوبة. اسأل صاحب العمل إن احتجت إلى تفاصيل.</p>}
          </div>
          {strategy && (
            <Link href={`/my/clients/${t.clientId}`} className="flex items-center gap-3 p-4 transition-colors hover:bg-page/70 sm:px-5">
              <Target className="size-6 shrink-0 text-b-600" aria-hidden />
              <span className="min-w-0 flex-1 font-semibold">استراتيجية {t.client}</span>
              <ChevronLeft className="size-[18px] shrink-0 text-ink-3" aria-hidden />
            </Link>
          )}
        </section>

        {done ? (
          <section className="flex items-center gap-3 rounded-2xl bg-ok-bg p-4 text-ok-ink">
            <CheckCircle2 className="size-6 shrink-0" aria-hidden />
            <p className="font-bold">اكتملت المهمة واعتُمدت{t.completed_at ? ` يوم ${fmtDate(toCairoDate(t.completed_at))}` : ""}.</p>
          </section>
        ) : (
          <>
            {t.status === "todo" && !last && <StartButton id={t.id} />}
            <section className="card p-4 sm:p-5">
              <h2 className="text-lg font-bold">{t.status === "review" ? "إضافة إلى التسليم" : "تسليم العمل"}</h2>
              <p className="mb-4 mt-0.5 text-sm text-ink-3">{t.status === "review" ? "وصل تسليمك وهو قيد المراجعة. إن نسيت شيئًا فأرسله هنا." : "ارفع الملفات أو ضع رابطها، ويصل إشعار لصاحب العمل."}</p>
              <WorkForm taskId={t.id} again={!!last} />
            </section>
          </>
        )}

        {t.deliveries.length > 0 && (
          <section className="card p-4 sm:p-5">
            <h2 className="mb-3 text-lg font-bold">ما سلّمته</h2>
            <div className="space-y-3">
              {t.deliveries.map((d, i) => (
                <DeliveryCard key={d.id} d={d} title={`التسليم ${fmtNum(t.deliveries.length - i)}`} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
