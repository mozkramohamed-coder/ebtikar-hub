import Link from "next/link";
import { ArrowLeft, Banknote, ChevronLeft, HandCoins, ReceiptText, TrendingUp, type LucideIcon } from "lucide-react";
import { balances, balancesReady, bookMonths, journal, payrollDue, totals } from "@/lib/accounts";
import { METHODS, WALLET_LABELS } from "@/lib/constants";
import { getData } from "@/lib/data";
import { addMonths, fmtMonth, fmtMonthShort, fmtNum, money, monthOf, shiftMonths, validMonth } from "@/lib/format";
import { count } from "@/lib/plural";
import { C_IN, C_OUT, ColumnChart } from "@/components/charts";
import { Amount } from "@/components/count-up";
import { AutoOpen } from "@/components/form-host";
import { BalancesButton, RecordMenu } from "@/components/money/actions";
import { JournalList } from "@/components/money/journal-list";
import { MonthNav } from "@/components/money/month-nav";
import { PageBar } from "@/components/money/page-bar";
import { Delta, Empty, Section } from "@/components/ui";

export const metadata = { title: "الحسابات" };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = monthOf(d.today);
  const month = validMonth(sp.month) && sp.month <= ym ? sp.month : ym;
  const now = month === ym;
  const t = totals(d, (x) => monthOf(x) === month);
  // الشهر الجاري يُقارن بالأيام نفسها من الشهر الماضي
  const upTo = shiftMonths(d.today, -1);
  const before = totals(d, (x) => monthOf(x) === addMonths(month, -1) && (!now || x <= upTo));
  const q = now ? "" : `month=${month}`;
  const rows: { label: string; value: number; icon: LucideIcon; href: string; out?: boolean }[] = [
    { label: "من العملاء", value: t.clients, icon: HandCoins, href: `/money/dues?tab=payments&month=${month}` },
    ...(t.other ? [{ label: "دخل آخر", value: t.other, icon: TrendingUp, href: `/money/cash?kind=income&month=${month}` }] : []),
    { label: "المصروفات", value: t.expenses, icon: ReceiptText, href: `/money/expenses?month=${month}`, out: true },
    ...(d.acc ? [{ label: "المرتبات والسلف", value: t.salaries, icon: Banknote, href: `/money/salaries${q && `?${q}`}`, out: true }] : []),
  ];
  const ready = balancesReady(d.moves);
  const bal = balances(d);
  const total = METHODS.reduce((s, m) => s + bal[m], 0);
  const debts = [...d.ledgers.values()].filter((l) => l.remaining > 0);
  const owed = debts.reduce((s, l) => s + l.remaining, 0);
  const bills = d.bills.reduce((s, b) => s + b.amount, 0);
  const due = d.acc ? payrollDue(d, d.today) : null;
  const log = journal(d, (id) => d.clientMap.get(id)?.name ?? "").filter((r) => monthOf(r.date) === month);
  const chart = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5)).map((m) => {
    const x = totals(d, (day) => monthOf(day) === m);
    return { label: fmtMonthShort(m), full: fmtMonth(m), partial: m === ym, values: { in: x.income, out: x.costs } };
  });

  return (
    <>
      <PageBar
        text={<MonthNav base="/money" month={month} months={bookMonths(d, d.today)} last={ym} />}
        actions={<RecordMenu acc={d.acc} />}
      />
      <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5 md:space-y-6">
          <section className="card overflow-hidden" aria-label={`نتيجة ${fmtMonth(month)}`}>
            <ul className="divide-y divide-line">
              {rows.map(({ label, value, icon: Icon, href, out }) => (
                <li key={label}>
                  <Link href={href} className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-page/60 md:px-5">
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${out ? "bg-bad-bg text-bad-ink" : "bg-ok-bg text-ok-ink"}`}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-ink-3">{out ? "خرج" : "دخل"}</span>
                      <span className="block font-semibold">{label}</span>
                    </span>
                    <span className="num text-lg font-bold whitespace-nowrap">{money(value)}</span>
                    <ChevronLeft className="size-4 shrink-0 text-ink-3 transition-transform group-hover:-translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="bg-navy px-4 py-4 text-white md:px-5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{t.profit < 0 ? "خسارة الشهر" : "صافي الربح"}</span>
                <span className={`num text-2xl font-bold whitespace-nowrap md:text-[28px] [&_span]:!text-inherit ${t.profit < 0 ? "text-[#ff9d9d]" : "text-spark"}`} data-profit={t.profit}>
                  <Amount n={Math.abs(t.profit)} />
                </span>
              </div>
              <p className="mt-1 text-[13px] text-b-200 [&_.text-bad-ink]:text-[#ff9d9d] [&_.text-ok-ink]:text-spark">
                <Delta now={t.profit} before={before.profit} note={now ? "عن الأيام نفسها من الشهر الماضي" : "عن الشهر الذي قبله"} />
              </p>
              {(t.draws > 0 || t.deposits > 0) && (
                <p className="mt-3 border-t border-white/15 pt-3 text-sm text-b-200">
                  {[t.draws > 0 && `سحبت لنفسك ${money(t.draws)}`, t.deposits > 0 && `أضفت إلى العمل ${money(t.deposits)}`].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </section>

          <Section
            flush
            title="آخر الحركات"
            hint={log.length ? `${count(log.length, "move")} في ${fmtMonth(month)}` : undefined}
            action={
              log.length > 0 && (
                <Link href={d.acc ? `/money/cash?month=${month}` : `/money/dues?tab=payments&month=${month}`} className="btn btn-ghost btn-sm -me-2">
                  كل الحركات <ArrowLeft className="size-4" aria-hidden />
                </Link>
              )
            }
          >
            {log.length ? <JournalList rows={log.slice(0, 6)} d={d} /> : <Empty icon={TrendingUp} title="لا حركات في هذا الشهر" text="سجّل أول دفعة أو مصروف ليظهر هنا." />}
          </Section>
        </div>

        <div className="grid min-w-0 gap-5 md:grid-cols-2 md:gap-6 xl:grid-cols-1">
          {d.acc && (
            <Section title="معك الآن" action={ready && <BalancesButton now={bal} label="تصحيح" className="btn btn-ghost btn-sm -me-2" />}>
              {ready ? (
                <>
                  <p className="num text-[26px] font-bold leading-8" data-total={total}>
                    <Amount n={total} />
                  </p>
                  <dl className="mt-3 divide-y divide-line text-sm">
                    {METHODS.filter((m) => bal[m] !== 0).map((m) => (
                      <div key={m} className="flex items-center justify-between py-2">
                        <dt className="text-ink-2">{WALLET_LABELS[m]}</dt>
                        <dd className={`num font-semibold ${bal[m] < 0 ? "text-bad-ink" : ""}`}>{fmtNum(bal[m], 2)}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : (
                <>
                  <p className="mb-3 text-sm leading-7 text-ink-2">اكتب ما معك اليوم نقدًا وفي البنك والمحافظ مرة واحدة، وبعدها نحسب رصيدك مع كل حركة.</p>
                  <BalancesButton now={bal} label="اكتب ما معك الآن" className="btn btn-soft w-full" />
                </>
              )}
            </Section>
          )}
          <Section title="لك وعليك" hint="الآن، بصرف النظر عن الشهر">
            <ul className="-mx-2 space-y-1">
              <DebtRow href="/money/dues" label="لك عند العملاء" hint={debts.length ? count(debts.length, "client") : d.clients.length ? "الكل سدّد ما عليه" : "لا عملاء بعد"} value={owed} tone="text-ok-ink" />
              {d.acc && <DebtRow href="/money/expenses#bills" label="فواتير عليك" hint={d.bills.length ? count(d.bills.length, "bill") : "لا فواتير مؤجلة"} value={bills} tone="text-bad-ink" />}
              {d.acc && d.staff.length > 0 && <DebtRow href={due && due.month !== ym ? `/money/salaries?month=${due.month}` : "/money/salaries"} label="مرتبات حان صرفها" hint={due ? `${count(due.rows.length, "salary")} عن ${fmtMonth(due.month)}` : "لا شيء متأخر"} value={due?.total ?? 0} tone="text-bad-ink" />}
            </ul>
          </Section>
        </div>
      </div>
      {chart.some((c) => c.values.in || c.values.out) && (
        <Section title="الدخل والخرج" hint="آخر ٦ أشهر. الشهر الجاري بلون أفتح لأنه لم ينتهِ." className="mt-5 md:mt-6">
          <ColumnChart
            data={chart}
            series={[
              { key: "in", label: "الدخل", color: C_IN },
              { key: "out", label: d.acc ? "المصروفات والمرتبات" : "المصروفات", color: C_OUT },
            ]}
          />
        </Section>
      )}
      {sp.new === "1" && <AutoOpen kind="payment" />}
    </>
  );
}

const DebtRow = ({ href, label, hint, value, tone }: { href: string; label: string; hint: string; value: number; tone: string }) => (
  <li>
    <Link href={href} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-page">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block truncate text-[13px] text-ink-3">{hint}</span>
      </span>
      <span className={`num font-bold whitespace-nowrap ${value ? tone : "text-ink-3"}`}>{fmtNum(value, 2)}</span>
    </Link>
  </li>
);
