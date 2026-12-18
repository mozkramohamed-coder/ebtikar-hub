import Link from "next/link";
import { AlarmClock, ArrowLeft, CalendarClock, CircleDollarSign, ListChecks, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { formOpts, dueOpts } from "@/lib/view";
import { addMonths, diffDays, fmtDateFull, fmtMonthShort, fmtNum, fmtTime, money, monthOf, toCairoDate } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { BarChart } from "@/components/bar-chart";
import { TaskRow } from "@/components/task-row";
import { Avatar, Empty, PageHeader, Progress, Section, StatCard } from "@/components/ui";
import { ToastOnLoad } from "@/components/toast";

export const metadata = { title: "الرئيسية" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ toast?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const opts = formOpts(d);
  const ym = monthOf(d.today);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Cairo" }).format(new Date()));
  const greet = hour < 12 ? "صباح الخير" : "مساء الخير";

  const collected = d.payments.filter((p) => monthOf(p.paid_at) === ym).reduce((s, p) => s + p.amount, 0);
  const spent = d.expenses.filter((e) => monthOf(e.spent_at) === ym).reduce((s, e) => s + e.amount, 0);
  const owed = [...d.ledgers.values()].reduce((s, l) => s + l.remaining, 0);
  const open = d.tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due_date && diffDays(t.due_date, d.today) < 0);
  const dueToday = open.filter((t) => t.due_date === d.today);
  const goal = d.profile?.monthly_goal ?? 0;

  const focus = [...overdue, ...dueToday].slice(0, 6);
  const todayAppts = d.appointments.filter((a) => toCairoDate(a.starts_at) === d.today);
  const debtors = d.clients
    .map((c) => ({ c, r: d.ledgers.get(c.id)?.remaining ?? 0 }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r)
    .slice(0, 5);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5));
  const chart = months.map((m) => ({ label: fmtMonthShort(m), value: d.payments.filter((p) => monthOf(p.paid_at) === m).reduce((s, p) => s + p.amount, 0), partial: m === ym }));
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));

  return (
    <>
      <PageHeader
        title={`${greet}، ${d.displayName}`}
        subtitle={`${fmtDateFull(d.today)} — ${overdue.length ? `لديك ${fmtNum(overdue.length)} مهام متأخرة` : dueToday.length ? `${fmtNum(dueToday.length)} مهام موعدها اليوم` : "لا توجد مهام متأخرة، عمل رائع"}`}
        actions={
          <>
            <AddButton kind="payment" variant="btn-secondary" clients={opts.clients} dues={dueOpts(d)} today={d.today} />
            <AddButton kind="task" {...opts} />
          </>
        }
      />

      {d.clients.length === 0 ? (
        <Section>
          <Empty
            icon={Sparkles}
            title="ابدأ بإضافة أول عميل"
            text="أضف عملاءك ثم مهامهم ودفعاتهم، وستظهر هنا الأرقام والتذكيرات تلقائيًا. لديك نسخة احتياطية من إكسل؟ استوردها من الإعدادات."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <AddButton kind="client" label="إضافة عميل" />
                <Link href="/settings#import" className="btn btn-secondary">
                  استيراد من إكسل
                </Link>
              </div>
            }
          />
        </Section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            <StatCard
              icon={CircleDollarSign}
              tone="ok"
              label="المحصَّل هذا الشهر"
              value={money(collected)}
              hint={goal ? `${fmtNum((collected / goal) * 100)}٪ من هدف ${fmtNum(goal)}` : <Link href="/settings" className="text-b-700 hover:underline">حدّد هدفًا شهريًا</Link>}
              href="/money"
            />
            <StatCard icon={Wallet} tone="warn" label="مستحق على العملاء" value={money(owed)} hint={`${fmtNum(debtors.length)} عملاء`} href="/money" />
            <StatCard icon={ListChecks} label="مهام مفتوحة" value={fmtNum(open.length)} hint={overdue.length ? `${fmtNum(overdue.length)} متأخرة` : "لا شيء متأخر"} tone={overdue.length ? "bad" : "b"} href="/tasks" />
            <StatCard icon={TrendingUp} tone="navy" label="صافي الشهر" value={money(collected - spent)} hint={`المصروفات ${fmtNum(spent)}`} href="/expenses" />
          </div>
          {goal > 0 && (
            <div className="card mt-4 p-4">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-semibold">الهدف الشهري</span>
                <span className="num text-ink-2">
                  {fmtNum(collected)} / {fmtNum(goal)} ج.م
                </span>
              </div>
              <Progress value={(collected / goal) * 100} tone={collected >= goal ? "bg-ok" : "bg-b-600"} />
            </div>
          )}

          <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
            <Section
              title="ركّز على هذه اليوم"
              action={
                <Link href="/tasks" className="btn btn-ghost btn-sm">
                  كل المهام <ArrowLeft className="size-4" />
                </Link>
              }
              className="!p-0 [&>div:first-child]:px-5 [&>div:first-child]:pt-5"
            >
              {focus.length ? (
                <div className="divide-y divide-line border-t border-line">
                  {focus.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      clientName={d.clientMap.get(t.client_id)?.name ?? ""}
                      remaining={d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0}
                      today={d.today}
                      packageName={t.package_id ? pkgName.get(t.package_id) : undefined}
                      opts={opts}
                    />
                  ))}
                </div>
              ) : (
                <Empty icon={AlarmClock} title="لا مهام متأخرة أو مستحقة اليوم" text="المهام القادمة تجدها في صفحة المهام مرتبة يومًا بيوم." />
              )}
            </Section>

            <div className="space-y-6">
              <Section title="مواعيد اليوم" action={<Link href="/calendar" className="btn btn-ghost btn-sm">التقويم</Link>}>
                {todayAppts.length ? (
                  <ul className="space-y-3">
                    {todayAppts.map((a) => (
                      <li key={a.id} className="flex items-center gap-3">
                        <span className="num grid h-11 w-16 place-items-center rounded-xl bg-b-50 text-sm font-bold text-b-700">{fmtTime(a.starts_at)}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{a.title}</span>
                          {a.client_id && <span className="text-[13px] text-ink-3">{d.clientMap.get(a.client_id)?.name}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-ink-3">
                    <CalendarClock className="size-4" /> لا مواعيد اليوم.
                  </p>
                )}
              </Section>
              <Section title="أعلى المستحقات">
                {debtors.length ? (
                  <ul className="space-y-3">
                    {debtors.map(({ c, r }) => (
                      <li key={c.id}>
                        <Link href={`/clients/${c.id}`} className="flex items-center gap-3 rounded-xl p-1 hover:bg-page">
                          <Avatar name={c.name} />
                          <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                          <span className="num font-bold text-warn-ink">{fmtNum(r)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-3">كل العملاء سددوا ما عليهم.</p>
                )}
              </Section>
            </div>
          </div>

          <Section title="التحصيل في آخر ٦ أشهر" className="mt-6" action={<Link href="/reports" className="btn btn-ghost btn-sm">التقارير</Link>}>
            <BarChart data={chart} />
            <p className="mt-2 text-xs text-ink-3">العمود الفاتح هو الشهر الحالي ولم ينتهِ بعد.</p>
          </Section>
        </>
      )}
      {sp.toast === "password" && <ToastOnLoad text="تم تغيير كلمة المرور بنجاح" />}
    </>
  );
}
