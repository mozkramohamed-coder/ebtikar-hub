import Link from "next/link";
import { ArrowLeft, CalendarClock, CircleDollarSign, ListChecks, PartyPopper, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { addDays, addMonths, diffDays, fmtDate, fmtDateFull, fmtMonth, fmtMonthShort, fmtNum, fmtTime, fmtWeekday, monthOf, toCairoDate } from "@/lib/format";
import { count } from "@/lib/plural";
import { dueSubscriptions, missingFixed } from "@/lib/recurring";
import { AddButton } from "@/components/add-buttons";
import { C_IN, C_OUT, ColumnChart } from "@/components/charts";
import { Amount, CountUp } from "@/components/count-up";
import { FixedExpensesBanner, SubscriptionsBanner } from "@/components/recurring";
import { TaskRow } from "@/components/task-row";
import { ToastOnLoad } from "@/components/toast";
import { ClientAvatar, Empty, PageHeader, Progress, Section, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "الرئيسية" };

const FOCUS = 6;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ toast?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = monthOf(d.today);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Cairo" }).format(new Date()));

  const sumPay = (m: string) => d.payments.reduce((s, p) => (monthOf(p.paid_at) === m ? s + p.amount : s), 0);
  const sumExp = (m: string) => d.expenses.reduce((s, e) => (monthOf(e.spent_at) === m ? s + e.amount : s), 0);
  const collected = sumPay(ym);
  const spent = sumExp(ym);
  const open = d.tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due_date && diffDays(t.due_date, d.today) < 0).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const dueToday = open.filter((t) => t.due_date === d.today);
  const goal = d.profile?.monthly_goal ?? 0;
  const focus = [...overdue, ...dueToday];
  const next = open.filter((t) => t.due_date && t.due_date > d.today).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const list = focus.length ? focus.slice(0, FOCUS) : next.slice(0, 4);

  const appts = d.appointments.filter((a) => toCairoDate(a.starts_at) >= d.today).slice(0, 4);
  const dayName = (x: string) => (x === d.today ? "اليوم" : x === addDays(d.today, 1) ? "غدًا" : diffDays(x, d.today) < 7 ? fmtWeekday(x) : fmtDate(x));
  const debtors = d.clients
    .map((c) => ({ c, r: d.ledgers.get(c.id)?.remaining ?? 0 }))
    .filter((x) => x.r > 0)
    .sort((a, b) => b.r - a.r);
  const owed = debtors.reduce((s, x) => s + x.r, 0);
  const chart = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5)).map((m) => ({ label: fmtMonthShort(m), full: fmtMonth(m), partial: m === ym, values: { in: sumPay(m), out: sumExp(m) } }));
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));
  const subs = dueSubscriptions(d.clients, d.packages, d.today).map((c) => ({ id: c.id, name: c.name, fee: c.monthly_fee ?? 0 }));
  const fixed = missingFixed(d.expenses, d.today);

  const status = overdue.length ? `لديك ${count(overdue.length, "overdue")}` : dueToday.length ? `${count(dueToday.length, "task")} موعدها اليوم` : d.clients.length ? "لا شيء متأخر، عمل رائع" : "لنبدأ";

  return (
    <>
      <PageHeader
        title={`${hour < 12 ? "صباح الخير" : "مساء الخير"}، ${d.displayName}`}
        subtitle={`${fmtDateFull(d.today)} · ${status}`}
        actions={
          <>
            <AddButton kind="payment" className="btn btn-secondary" />
            <AddButton kind="task" />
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
          <Stats>
            <StatCard icon={CircleDollarSign} tone="ok" label="المحصَّل هذا الشهر" value={<Amount n={collected} />} hint={goal ? `${fmtNum((collected / goal) * 100)}٪ من الهدف` : `الشهر الماضي ${fmtNum(sumPay(addMonths(ym, -1)))}`} href="/money?tab=payments" />
            <StatCard icon={Wallet} tone="warn" label="مستحق على العملاء" value={<Amount n={owed} />} hint={debtors.length ? `على ${count(debtors.length, "client")}` : "الكل سدّد ما عليه"} href="/money" />
            <StatCard icon={ListChecks} tone={overdue.length ? "bad" : "b"} label="مهام مفتوحة" value={<CountUp value={open.length} />} hint={overdue.length ? `منها ${count(overdue.length, "overdue")}` : "لا شيء متأخر"} href="/tasks" />
            <StatCard icon={TrendingUp} tone="navy" label="صافي الشهر" value={<Amount n={collected - spent} />} hint={`المصروفات ${fmtNum(spent)}`} href="/reports" />
          </Stats>

          {goal > 0 ? (
            <div className="card mt-3 p-4 md:mt-4 md:px-5">
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold">{collected >= goal ? "حققت هدف الشهر" : "الهدف الشهري"}</span>
                <span className="num text-ink-2">{collected >= goal ? `${fmtNum(collected)} من ${fmtNum(goal)} ج.م` : `باقٍ ${fmtNum(goal - collected)} من ${fmtNum(goal)} ج.م`}</span>
              </div>
              <Progress value={(collected / goal) * 100} tone={collected >= goal ? "bg-ok" : "bg-b-600"} />
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-3">
              حدّد{" "}
              <Link href="/settings#profile" className="link">
                هدفًا شهريًا
              </Link>{" "}
              لتتابع تقدّمك نحوه من هنا.
            </p>
          )}

          {(subs.length > 0 || fixed.length > 0) && (
            <div className="mt-3 grid gap-3 md:mt-4 md:gap-4 lg:grid-flow-col lg:auto-cols-fr">
              <SubscriptionsBanner clients={subs} />
              <FixedExpensesBanner items={fixed.map((x) => ({ title: x.title, amount: x.amount }))} />
            </div>
          )}

          <div className="mt-5 grid items-start gap-5 md:mt-6 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-5 md:space-y-6">
              <Section
                flush
                title={focus.length ? "ركّز على هذه اليوم" : "القادم قريبًا"}
                action={
                  <Link href="/tasks" className="btn btn-ghost btn-sm -me-2">
                    {focus.length > FOCUS ? `كل المهام (${fmtNum(open.length)})` : "كل المهام"} <ArrowLeft className="size-4" aria-hidden />
                  </Link>
                }
              >
                {list.length ? (
                  <div className="divide-y divide-line">
                    {list.map((t) => (
                      <TaskRow key={t.id} task={t} clientName={d.clientMap.get(t.client_id)?.name ?? ""} remaining={d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0} today={d.today} packageName={t.package_id ? pkgName.get(t.package_id) : undefined} />
                    ))}
                  </div>
                ) : (
                  <Empty icon={PartyPopper} title="لا مهام بموعد قريب" text="أضف مهمة وحدّد موعدها، وستظهر هنا قبل أن تتأخر." action={<AddButton kind="task" className="btn btn-soft" />} />
                )}
              </Section>
              <Section
                title="الدخل والمصروفات"
                hint="آخر ٦ أشهر. الشهر الجاري بلون أفتح لأنه لم ينتهِ."
                action={
                  <Link href="/reports" className="btn btn-ghost btn-sm -me-2">
                    التقارير <ArrowLeft className="size-4" aria-hidden />
                  </Link>
                }
              >
                <ColumnChart
                  data={chart}
                  series={[
                    { key: "in", label: "المحصَّل", color: C_IN },
                    { key: "out", label: "المصروفات", color: C_OUT },
                  ]}
                />
              </Section>
            </div>

            <div className="grid min-w-0 gap-5 md:grid-cols-2 md:gap-6 xl:grid-cols-1">
              <Section title="المواعيد القادمة" action={<AddButton kind="appointment" label="موعد" className="btn btn-ghost btn-sm -me-2" />}>
                {appts.length ? (
                  <ul className="-mx-2 space-y-1">
                    {appts.map((a) => {
                      const day = toCairoDate(a.starts_at);
                      return (
                        <li key={a.id}>
                          <Link href={`/calendar?m=${monthOf(day)}&day=${day}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-page">
                            <span className={`grid h-12 w-[72px] shrink-0 place-content-center rounded-xl text-center ${day === d.today ? "bg-b-600 text-white" : "bg-b-50 text-b-700"}`}>
                              <span className="block text-xs">{dayName(day)}</span>
                              <span className="num block text-[13px] font-bold">{fmtTime(a.starts_at)}</span>
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{a.title}</span>
                              {a.client_id && <span className="block truncate text-[13px] text-ink-3">{d.clientMap.get(a.client_id)?.name}</span>}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-ink-3">
                    <CalendarClock className="size-4" aria-hidden /> لا مواعيد قادمة.
                  </p>
                )}
              </Section>
              <Section
                title="أعلى المستحقات"
                action={
                  debtors.length > 5 && (
                    <Link href="/clients?show=owes" className="btn btn-ghost btn-sm -me-2">
                      الكل
                    </Link>
                  )
                }
              >
                {debtors.length ? (
                  <ul className="-mx-2 space-y-1">
                    {debtors.slice(0, 5).map(({ c, r }) => (
                      <li key={c.id}>
                        <Link href={`/clients/${c.id}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-page">
                          <ClientAvatar name={c.name} logo={c.logo_path} />
                          <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                          <span className="num font-bold text-warn-ink">{fmtNum(r)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-3">كل العملاء سدّدوا ما عليهم.</p>
                )}
              </Section>
            </div>
          </div>
        </>
      )}
      {sp.toast === "password" && <ToastOnLoad text="تم تغيير كلمة المرور بنجاح" />}
    </>
  );
}
