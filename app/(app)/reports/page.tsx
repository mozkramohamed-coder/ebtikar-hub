import Link from "next/link";
import { Download } from "lucide-react";
import { getData } from "@/lib/data";
import { buildReport, PACKAGE_TYPE, parseParams } from "@/lib/reports";
import { METHOD_LABELS, STATUS_COLORS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDate, fmtDateFull, fmtMonth, fmtNum, money } from "@/lib/format";
import { BarChart } from "@/components/bar-chart";
import { PrintButton } from "@/components/print-button";
import { Badge, Empty, PageHeader, Section, StatCard } from "@/components/ui";

export const metadata = { title: "التقارير" };

const PERIODS: [string, string][] = [
  ["this_month", "هذا الشهر"],
  ["last_month", "الشهر الماضي"],
  ["this_year", "هذا العام"],
  ["all", "كل الفترات"],
  ["custom", "فترة مخصصة"],
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const p = parseParams(sp);
  const r = buildReport(d, p);
  const showWork = p.view !== "money";
  const showMoney = p.view !== "work";
  const q = new URLSearchParams(Object.entries({ type: p.type, client: p.client, period: p.period, from: p.from, to: p.to, view: p.view }).filter(([, v]) => v) as [string, string][]);
  const label = p.type === "client" ? `تقرير العميل: ${r.clients[0]?.name ?? ""}` : "التقرير الإجمالي";

  return (
    <>
      <PageHeader
        title="التقارير"
        subtitle={`${label} · ${r.range.label}${r.range.from || r.range.to ? ` (${r.range.from ? fmtDateFull(r.range.from) : "البداية"} ← ${r.range.to ? fmtDateFull(r.range.to) : "اليوم"})` : ""}`}
        actions={
          <>
            <PrintButton />
            <a href={`/api/reports/xlsx?${q}`} className="btn btn-primary" download>
              <Download className="size-[18px]" /> تصدير إكسل
            </a>
          </>
        }
      />

      <form action="/reports" className="card no-print mb-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm font-semibold">
          نوع التقرير
          <select name="type" defaultValue={p.type} className="field-input mt-1.5">
            <option value="all">كل العملاء</option>
            <option value="client">عميل محدد</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          العميل
          <select name="client" defaultValue={p.client ?? ""} className="field-input mt-1.5">
            <option value="">—</option>
            {d.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          الفترة
          <select name="period" defaultValue={p.period} className="field-input mt-1.5">
            {PERIODS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
          <label>
            من
            <input type="date" name="from" defaultValue={p.from} className="field-input mt-1.5 px-2" />
          </label>
          <label>
            إلى
            <input type="date" name="to" defaultValue={p.to} className="field-input mt-1.5 px-2" />
          </label>
        </div>
        <label className="text-sm font-semibold">
          العرض
          <div className="mt-1.5 flex gap-2">
            <select name="view" defaultValue={p.view} className="field-input">
              <option value="both">الشغل والمال</option>
              <option value="work">الشغل فقط</option>
              <option value="money">المال فقط</option>
            </select>
            <button className="btn btn-primary shrink-0">عرض</button>
          </div>
        </label>
      </form>

      {showWork && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          <StatCard label="مهام جديدة" value={fmtNum(r.work.newCount)} hint={`قيمتها ${fmtNum(r.work.newValue)} ج.م`} />
          <StatCard label="تم تسليمه" value={fmtNum(r.work.deliveredCount)} hint={`قيمته ${fmtNum(r.work.deliveredValue)} ج.م`} tone="ok" />
          <StatCard label="مهام مفتوحة الآن" value={fmtNum(r.work.openCount)} />
          <StatCard label="سُلّم ولم يُدفع (الآن)" value={money(r.work.deliveredUnpaid)} tone="warn" />
        </div>
      )}
      {showMoney && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
          <StatCard label="المحصَّل في الفترة" value={money(r.money.collected)} tone="ok" />
          <StatCard label="متوسط التحصيل الشهري" value={money(r.average.collected)} hint={r.average.months ? `على ${fmtNum(r.average.months)} شهر${r.average.excludedCurrent ? " (بدون الشهر الحالي)" : ""}` : undefined} />
          <StatCard label="أعلى شهر" value={r.average.bestMonth ? money(r.average.bestMonth.collected) : "—"} hint={r.average.bestMonth ? fmtMonth(r.average.bestMonth.month) : undefined} />
          <StatCard label={r.money.balance < 0 ? "رصيد مقدّم" : "المتبقي حتى نهاية الفترة"} value={money(Math.abs(r.money.balance))} tone={r.money.balance > 0 ? "warn" : "ok"} />
        </div>
      )}

      {showMoney && (
        <Section title="التحصيل شهرًا بشهر" className="mb-6">
          <BarChart data={r.chart.map((m) => ({ label: m.label, value: m.collected, partial: m.partial }))} />
        </Section>
      )}

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {showWork && (
          <Section title="المسلَّم حسب النوع">
            {r.byType.length ? (
              <ul className="space-y-3">
                {r.byType.map((x) => (
                  <li key={x.type} className="flex items-center justify-between text-sm">
                    <span className="font-semibold">{x.type === PACKAGE_TYPE ? "باقات" : typeLabel(x.type)}</span>
                    <span className="num text-ink-2">
                      {fmtNum(x.count)} · <b className="text-ink">{fmtNum(x.value)} ج.م</b>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">لا تسليمات في هذه الفترة.</p>
            )}
          </Section>
        )}
        {showMoney && (
          <Section title="التحصيل حسب طريقة الدفع">
            {r.byMethod.length ? (
              <ul className="space-y-3">
                {r.byMethod.map((x) => (
                  <li key={x.method} className="flex items-center justify-between text-sm">
                    <span className="font-semibold">{METHOD_LABELS[x.method]}</span>
                    <b className="num">{fmtNum(x.value)} ج.م</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">لا دفعات في هذه الفترة.</p>
            )}
          </Section>
        )}
      </div>

      {p.type === "all" ? (
        <Section title="حسب العميل" className="!p-0 [&>div:first-child]:px-5 [&>div:first-child]:pt-5">
          {r.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead className="bg-page/60">
                  <tr>
                    <th className="th">العميل</th>
                    <th className="th text-end">مهام جديدة</th>
                    <th className="th text-end">المسلَّم</th>
                    <th className="th text-end">المحصَّل</th>
                    <th className="th text-end">الرصيد الآن</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((x) => (
                    <tr key={x.client.id}>
                      <td className="td">
                        <Link href={`/reports?type=client&client=${x.client.id}&period=${p.period}`} className="font-semibold hover:text-b-700">
                          {x.client.name}
                        </Link>
                      </td>
                      <td className="td num text-end">{fmtNum(x.newCount)}</td>
                      <td className="td num text-end">{fmtNum(x.delivered)}</td>
                      <td className="td num text-end font-bold text-ok-ink">{fmtNum(x.collected)}</td>
                      <td className={`td num text-end font-bold ${x.balance > 0 ? "text-warn-ink" : ""}`}>{fmtNum(x.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="لا بيانات في هذه الفترة" />
          )}
        </Section>
      ) : (
        r.statement && (
          <Section title="كشف الحساب" className="!p-0 [&>div:first-child]:px-5 [&>div:first-child]:pt-5">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px]">
                <thead className="bg-page/60">
                  <tr>
                    <th className="th">التاريخ</th>
                    <th className="th">البيان</th>
                    <th className="th text-end">مدين</th>
                    <th className="th text-end">دائن</th>
                    <th className="th text-end">الرصيد</th>
                  </tr>
                </thead>
                <tbody>
                  {r.range.from && (
                    <tr>
                      <td className="td" />
                      <td className="td font-semibold">رصيد أول الفترة</td>
                      <td className="td" />
                      <td className="td" />
                      <td className="td num text-end font-bold">{fmtNum(r.statement.opening)}</td>
                    </tr>
                  )}
                  {r.statement.lines.map((l, i) => (
                    <tr key={i}>
                      <td className="td num whitespace-nowrap">{fmtDate(l.date)}</td>
                      <td className="td">{l.desc}</td>
                      <td className="td num text-end">{l.debit ? fmtNum(l.debit) : ""}</td>
                      <td className="td num text-end text-ok-ink">{l.credit ? fmtNum(l.credit) : ""}</td>
                      <td className="td num text-end font-semibold">{fmtNum(l.balance)}</td>
                    </tr>
                  ))}
                  <tr className="bg-page/60">
                    <td className="td" />
                    <td className="td font-bold">الرصيد في نهاية الفترة</td>
                    <td className="td" />
                    <td className="td" />
                    <td className="td num text-end font-bold">{fmtNum(r.statement.closing)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {r.clientTasks.length > 0 && (
              <div className="border-t border-line p-5">
                <h3 className="mb-3 font-bold">حالة المهام</h3>
                <ul className="space-y-2">
                  {r.clientTasks.slice(0, 60).map(({ task, remaining }) => (
                    <li key={task.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">{task.title}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <Badge className={STATUS_COLORS[task.status]}>{STATUS_LABELS[task.status]}</Badge>
                        {remaining > 0 && <span className="num text-warn-ink">متبقٍ {fmtNum(remaining)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        )
      )}
    </>
  );
}
