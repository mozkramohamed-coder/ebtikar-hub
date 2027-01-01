import Link from "next/link";
import { ArrowRight, Banknote, Clock3, Download, FileText, HandCoins, Hourglass, ListPlus, ListTodo, PackageCheck, Receipt, TrendingUp, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { buildReport, PACKAGE_TYPE, parseParams } from "@/lib/reports";
import { METHOD_LABELS, STATUS_COLORS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDateFull, fmtMonth, fmtNum, money } from "@/lib/format";
import { count } from "@/lib/plural";
import { C_IN, C_OUT, ColumnChart, HBars } from "@/components/charts";
import { Amount, CountUp } from "@/components/count-up";
import { FilterChips, NavSelect, Segmented } from "@/components/filters";
import { PrintButton } from "@/components/print-button";
import { ReportRange } from "@/components/report-range";
import { Badge, Delta, Empty, Logo, PageHeader, Section, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "التقارير" };

const PERIOD_LABELS: [string, string][] = [
  ["this_month", "هذا الشهر"],
  ["last_month", "الشهر الماضي"],
  ["last_3", "آخر ٣ أشهر"],
  ["this_year", "هذا العام"],
  ["all", "كل الفترات"],
  ["custom", "فترة مخصصة"],
];
const TASKS_SHOWN = 40;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const r = buildReport(d, parseParams(sp));
  const p = r.params;
  const client = p.type === "client" ? r.clients[0] : null;
  const showWork = p.view !== "money";
  const showMoney = p.view !== "work";
  const params = { client: p.client, period: p.period === "this_month" ? undefined : p.period, from: p.period === "custom" ? p.from : undefined, to: p.period === "custom" ? p.to : undefined, view: p.view === "both" ? undefined : p.view };
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
  const rangeText = r.range.from || r.range.to ? `${r.range.from ? fmtDateFull(r.range.from) : "البداية"} – ${r.range.to ? fmtDateFull(r.range.to) : "اليوم"}` : "منذ البداية حتى اليوم";
  const title = client ? `تقرير ${client.name}` : "التقارير";
  const note = r.previous?.note ?? "في الفترة";
  const empty = !r.monthly.some((m) => m.collected || m.delivered || m.newCount || m.expenses || m.other);
  const chart = r.chart.map((m) => ({ label: m.label, full: m.fullLabel, partial: m.partial, values: { in: m.collected + m.other, out: m.expenses, work: m.delivered } }));
  const showCosts = showMoney && !client && (r.byCategory.length > 0 || r.money.other > 0);
  const hasOther = r.monthly.some((m) => m.other);
  const agingRows = [
    { label: "حتى ٣٠ يومًا", value: r.aging.d30 },
    { label: "٣١ – ٦٠ يومًا", value: r.aging.d60 },
    { label: "٦١ – ٩٠ يومًا", value: r.aging.d90 },
    { label: "أكثر من ٩٠ يومًا", value: r.aging.older },
    { label: "لم يُسلَّم بعد", value: r.aging.open },
  ].filter((x) => x.value > 0);

  return (
    <>
      <div className="print-only mb-6 border-b-2 border-navy pb-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xl font-bold">{client ? title : "التقرير الإجمالي"}</p>
            <p className="mt-1 text-sm text-ink-2">
              {r.range.label} · {rangeText}
            </p>
            <p className="text-xs text-ink-3">
              {d.profile?.business_name || d.displayName} · صدر في {fmtDateFull(d.today)}
            </p>
          </div>
          <Logo className="h-11 w-auto" />
        </div>
      </div>

      <div className="no-print">
        {client && (
          <Link href={`/clients/${client.id}`} className="mb-3 inline-flex h-9 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-b-700">
            <ArrowRight className="size-4" aria-hidden /> صفحة العميل
          </Link>
        )}
        <PageHeader
          title={title}
          subtitle={`${r.range.label} · ${rangeText}`}
          actions={
            <>
              <PrintButton />
              <a href={`/api/reports/xlsx?${q}`} className="btn btn-primary" download>
                <Download className="size-[18px]" aria-hidden /> تصدير إكسل
              </a>
            </>
          }
        />
        <div className="card mb-5 space-y-3 p-3 md:mb-6 md:p-4">
          <FilterChips base="/reports" params={params} name="period" label="الفترة" current={p.period} options={PERIOD_LABELS} />
          {p.period === "custom" && <ReportRange from={p.from} to={p.to} today={d.today} params={params} />}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <NavSelect base="/reports" params={params} name="client" value={p.client ?? ""} label="العميل" className="!h-11 !rounded-xl sm:w-64" options={[["", "كل العملاء"], ...d.clients.map((c) => [c.id, c.name + (c.archived ? " (مؤرشف)" : "")] as [string, string])]} />
            <Segmented
              base="/reports"
              params={params}
              name="view"
              label="محتوى التقرير"
              current={p.view}
              options={[
                { value: "both", label: "الكل" },
                { value: "money", label: "المالية" },
                { value: "work", label: "العمل" },
              ]}
            />
          </div>
        </div>
      </div>

      {empty && !r.statement?.lines.length ? (
        <div className="card">
          <Empty icon={FileText} title="لا حركة في هذه الفترة" text="جرّب فترة أطول، أو اختر «كل الفترات»." />
        </div>
      ) : (
        <div className="space-y-5 md:space-y-6 print:space-y-3">
          {showMoney && (
            <Stats>
              <StatCard icon={Banknote} tone="ok" label="المحصَّل" value={<Amount n={r.money.collected} />} hint={r.previous ? <Delta now={r.money.collected} before={r.previous.collected} note={note} /> : r.average.months > 1 ? `بمتوسط ${fmtNum(r.average.collected)} في الشهر` : undefined} />
              {client ? (
                <StatCard icon={PackageCheck} label="قيمة المسلَّم" value={<Amount n={r.work.deliveredValue} />} hint={r.previous ? <Delta now={r.work.deliveredValue} before={r.previous.delivered} note={note} /> : undefined} />
              ) : (
                <StatCard icon={Receipt} tone="bad" label={r.money.salaries ? "المصروفات والمرتبات" : "المصروفات"} value={<Amount n={r.money.expenses} />} hint={r.previous ? <Delta now={r.money.expenses} before={r.previous.expenses} goodUp={false} note={note} /> : undefined} />
              )}
              {client ? (
                <StatCard icon={TrendingUp} tone="navy" label="متوسط التحصيل الشهري" value={<Amount n={r.average.collected} />} hint={r.average.bestMonth ? `الأعلى ${fmtMonth(r.average.bestMonth.month)}` : undefined} />
              ) : (
                <StatCard
                  icon={TrendingUp}
                  tone="navy"
                  label="صافي الربح"
                  value={<Amount n={r.money.net} />}
                  hint={r.previous ? <Delta now={r.money.net} before={r.previous.collected + r.previous.other - r.previous.expenses} note={note} /> : r.money.collected > 0 ? `${fmtNum((r.money.net / r.money.collected) * 100)}٪ من المحصَّل` : undefined}
                />
              )}
              <StatCard icon={Wallet} tone={r.aging.total > 0 ? "warn" : "ok"} label="المستحق الآن" value={<Amount n={r.aging.total} />} hint={r.work.deliveredUnpaid > 0 ? `منه ${fmtNum(r.work.deliveredUnpaid)} عن عمل سُلّم` : "لا شيء متأخر السداد"} />
            </Stats>
          )}
          {showWork && (
            <Stats>
              <StatCard icon={ListPlus} label="عمل جديد" value={<Amount n={r.work.newValue} />} hint={count(r.work.newCount, "task")} />
              {client && showMoney ? (
                <StatCard icon={PackageCheck} tone="ok" label="مهام سُلّمت" value={<CountUp value={r.work.deliveredCount} />} hint="في الفترة" />
              ) : (
                <StatCard icon={PackageCheck} tone="ok" label="عمل سُلّم" value={<Amount n={r.work.deliveredValue} />} hint={count(r.work.deliveredCount, "task")} />
              )}
              <StatCard icon={ListTodo} label="مهام مفتوحة الآن" value={<CountUp value={r.work.openCount} />} hint="بكل حالاتها" />
              <StatCard icon={Clock3} tone="navy" label="متوسط قيمة الساعة" value={r.hourly.rate ? <Amount n={Math.round(r.hourly.rate)} /> : "—"} hint={r.hourly.rate ? `من ${count(Math.round(r.hourly.hours), "hour")} مسجلة` : "سجّل ساعات المهام لتظهر"} />
            </Stats>
          )}

          <Section title={!showMoney ? "قيمة المسلَّم شهرًا بشهر" : client ? "التحصيل شهرًا بشهر" : "الدخل والخرج شهرًا بشهر"} hint={r.chart.some((m) => m.partial) ? "الشهر الجاري بلون أفتح لأنه لم ينتهِ." : undefined}>
            <ColumnChart
              data={chart}
              series={
                !showMoney
                  ? [{ key: "work", label: "المسلَّم", color: C_IN }]
                  : client
                    ? [{ key: "in", label: "المحصَّل", color: C_IN }]
                    : [
                        { key: "in", label: "الدخل", color: C_IN },
                        { key: "out", label: d.staff.length ? "المصروفات والمرتبات" : "المصروفات", color: C_OUT },
                      ]
              }
            />
          </Section>

          <div className={`grid gap-5 md:gap-6 print:grid-cols-3 print:gap-3 ${showCosts && showWork ? "md:grid-cols-2" : "md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]"}`}>
            {showMoney && (
              <Section title="أعمار المستحقات" hint="المبالغ غير المدفوعة الآن، حسب المدة منذ التسليم.">
                {agingRows.length ? <HBars rows={agingRows} color={C_OUT} /> : <p className="py-4 text-sm text-ink-3">لا مستحقات. كل شيء مدفوع.</p>}
              </Section>
            )}
            {showWork && (
              <Section title="المسلَّم حسب النوع" hint="قيمة ما سُلّم في الفترة.">
                {r.byType.length ? (
                  <HBars rows={r.byType.map((x) => ({ label: x.type === PACKAGE_TYPE ? "باقات" : typeLabel(x.type), value: x.value, hint: count(x.count, x.type === PACKAGE_TYPE ? "package" : "task") }))} />
                ) : (
                  <p className="py-4 text-sm text-ink-3">لا تسليمات في هذه الفترة.</p>
                )}
              </Section>
            )}
            {showMoney && (
              <Section title="التحصيل حسب طريقة الدفع">{r.byMethod.length ? <HBars rows={r.byMethod.map((x) => ({ label: METHOD_LABELS[x.method], value: x.value }))} /> : <p className="py-4 text-sm text-ink-3">لا دفعات في هذه الفترة.</p>}</Section>
            )}
            {showCosts && (
              <Section title="أين ذهب المال؟" hint={r.money.other > 0 ? `ودخل آخر من غير العملاء: ${money(r.money.other)}` : "المصروفات والمرتبات حسب التصنيف."}>
                {r.byCategory.length ? <HBars rows={r.byCategory} color={C_OUT} /> : <p className="py-4 text-sm text-ink-3">لا مصروفات في هذه الفترة.</p>}
              </Section>
            )}
          </div>

          {r.monthly.length > 1 && (
            <Section flush title="شهرًا بشهر" className="breakable">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-page/70">
                    <tr>
                      <th className="th">الشهر</th>
                      {showWork && <th className="th !text-end max-md:hidden print:table-cell">مهام سُلّمت</th>}
                      {showWork && <th className={`th !text-end print:table-cell ${showMoney ? "max-sm:hidden" : ""}`}>قيمة المسلَّم</th>}
                      {showMoney && <th className="th !text-end">{hasOther ? "الدخل" : "المحصَّل"}</th>}
                      {showMoney && !client && <th className="th !text-end">{d.staff.length ? "الخرج" : "المصروفات"}</th>}
                      {showMoney && !client && <th className="th !text-end">الصافي</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {[...r.monthly].reverse().map((m) => (
                      <tr key={m.month} className="transition-colors hover:bg-page/60">
                        <td className="td font-semibold whitespace-nowrap">
                          {m.fullLabel}
                          {m.partial && <span className="block text-xs font-normal text-ink-3 sm:ms-2 sm:inline">جارٍ</span>}
                        </td>
                        {showWork && <td className="td num text-end text-ink-2 max-md:hidden print:table-cell">{fmtNum(m.deliveredCount)}</td>}
                        {showWork && <td className={`td num text-end text-ink-2 print:table-cell ${showMoney ? "max-sm:hidden" : ""}`}>{fmtNum(m.delivered)}</td>}
                        {showMoney && <td className="td num text-end">{fmtNum(m.collected + m.other)}</td>}
                        {showMoney && !client && <td className="td num text-end text-ink-2">{fmtNum(m.expenses)}</td>}
                        {showMoney && !client && <td className={`td num text-end font-bold ${m.net < 0 ? "text-bad-ink" : ""}`}>{fmtNum(m.net)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>
          )}

          {p.type === "all" ? (
            <Section flush title="حسب العميل" hint="اضغط اسم العميل لتقريره وكشف حسابه." className="breakable">
              {r.rows.length ? (
                <table className="w-full">
                  <thead className="bg-page/70">
                    <tr>
                      <th className="th">العميل</th>
                      <th className="th !text-end max-md:hidden print:table-cell">مهام جديدة</th>
                      <th className="th !text-end max-sm:hidden print:table-cell">المسلَّم</th>
                      <th className="th !text-end">المحصَّل</th>
                      <th className="th !text-end">الرصيد الآن</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.rows.map((x) => (
                      <tr key={x.client.id} className="transition-colors hover:bg-page/60">
                        <td className="td">
                          <Link href={`/reports?${new URLSearchParams({ ...Object.fromEntries(q), client: x.client.id })}`} className="font-semibold hover:text-b-700">
                            {x.client.name}
                          </Link>
                        </td>
                        <td className="td num text-end text-ink-2 max-md:hidden print:table-cell">{fmtNum(x.newCount)}</td>
                        <td className="td num text-end text-ink-2 max-sm:hidden print:table-cell">{fmtNum(x.delivered)}</td>
                        <td className="td num text-end">{fmtNum(x.collected)}</td>
                        <td className={`td num text-end font-bold ${x.balance > 0 ? "text-warn-ink" : "text-ok-ink"}`}>
                          {x.balance < 0 ? <>مقدّم {fmtNum(-x.balance)}</> : fmtNum(x.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty title="لا عملاء بعد" />
              )}
            </Section>
          ) : (
            r.statement && (
              <>
                <Section flush title="كشف الحساب" hint="كل ما استحق وما دُفع، والرصيد بعد كل حركة." className="breakable">
                  <table className="w-full">
                    <thead className="bg-page/70">
                      <tr>
                        <th className="th">البيان</th>
                        <th className="th max-sm:hidden print:table-cell">التاريخ</th>
                        <th className="th !text-end max-sm:hidden print:table-cell">المستحق</th>
                        <th className="th !text-end max-sm:hidden print:table-cell">المدفوع</th>
                        <th className="th !text-end sm:hidden print:hidden">الحركة</th>
                        <th className="th !text-end">الرصيد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.range.from && (
                        <tr className="bg-page/40">
                          <td className="td font-semibold">الرصيد في بداية الفترة</td>
                          <td className="td max-sm:hidden print:table-cell" />
                          <td className="td max-sm:hidden print:table-cell" />
                          <td className="td max-sm:hidden print:table-cell" />
                          <td className="td sm:hidden print:hidden" />
                          <td className="td num text-end font-bold">{fmtNum(r.statement.opening, 2)}</td>
                        </tr>
                      )}
                      {r.statement.lines.map((l, i) => (
                        <tr key={i}>
                          <td className="td">
                            {l.desc}
                            <span className="block text-xs text-ink-3 sm:hidden print:hidden">{fmtDateFull(l.date)}</span>
                          </td>
                          <td className="td whitespace-nowrap text-ink-2 max-sm:hidden print:table-cell">{fmtDateFull(l.date)}</td>
                          <td className="td num text-end max-sm:hidden print:table-cell">{l.debit ? fmtNum(l.debit, 2) : ""}</td>
                          <td className="td num text-end text-ok-ink max-sm:hidden print:table-cell">{l.credit ? fmtNum(l.credit, 2) : ""}</td>
                          <td className={`td num text-end whitespace-nowrap sm:hidden print:hidden ${l.credit ? "text-ok-ink" : ""}`} dir="ltr">
                            {l.credit ? `− ${fmtNum(l.credit, 2)}` : l.debit ? `+ ${fmtNum(l.debit, 2)}` : ""}
                          </td>
                          <td className="td num text-end font-semibold">{fmtNum(l.balance, 2)}</td>
                        </tr>
                      ))}
                      <tr className="bg-navy text-white">
                        <td className="td border-navy font-bold">{r.statement.closing < 0 ? "رصيد مقدّم للعميل" : "المستحق على العميل"}</td>
                        <td className="td border-navy max-sm:hidden print:table-cell" />
                        <td className="td border-navy max-sm:hidden print:table-cell" />
                        <td className="td border-navy max-sm:hidden print:table-cell" />
                        <td className="td border-navy sm:hidden print:hidden" />
                        <td className="td num border-navy text-end text-base font-bold whitespace-nowrap">{money(Math.abs(r.statement.closing))}</td>
                      </tr>
                    </tbody>
                  </table>
                </Section>
                {showWork && r.clientTasks.length > 0 && (
                  <Section flush title="حالة المهام" hint={count(r.clientTasks.length, "task")} className="breakable no-print">
                    <ul className="divide-y divide-line">
                      {r.clientTasks.slice(0, TASKS_SHOWN).map(({ task, remaining }) => (
                        <li key={task.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm md:px-5">
                          <span className="min-w-0 flex-1 truncate font-semibold">{task.title}</span>
                          {remaining > 0 && (
                            <span className="num flex shrink-0 items-center gap-1 text-warn-ink">
                              <Hourglass className="size-3.5" aria-label="متبقٍ" /> {fmtNum(remaining)}
                            </span>
                          )}
                          <Badge className={STATUS_COLORS[task.status]}>{STATUS_LABELS[task.status]}</Badge>
                        </li>
                      ))}
                    </ul>
                    {r.clientTasks.length > TASKS_SHOWN && (
                      <div className="border-t border-line p-3 text-center">
                        <Link href={`/tasks?status=all&client=${client!.id}`} className="btn btn-secondary btn-sm">
                          عرض كل المهام ({fmtNum(r.clientTasks.length)})
                        </Link>
                      </div>
                    )}
                  </Section>
                )}
                {r.aging.total > 0 && (
                  <Link href={`/clients/${client!.id}/invoice`} className="btn btn-secondary no-print">
                    <HandCoins className="size-[18px]" aria-hidden /> كشف مستحقات لإرساله للعميل
                  </Link>
                )}
              </>
            )
          )}
        </div>
      )}
    </>
  );
}
