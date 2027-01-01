import { Banknote, CalendarClock, Receipt, Repeat, TrendingUp } from "lucide-react";
import { totals } from "@/lib/accounts";
import { METHOD_LABELS } from "@/lib/constants";
import { getData } from "@/lib/data";
import { addMonths, diffDays, fmtDateFull, fmtMonth, fmtNum, money, monthOf, shiftMonths, validMonth } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { missingFixed } from "@/lib/recurring";
import { AddButton, EditButton } from "@/components/add-buttons";
import { C_OUT, HBars } from "@/components/charts";
import { Amount } from "@/components/count-up";
import { DeleteButton } from "@/components/delete-button";
import { LoadMore, NavSelect } from "@/components/filters";
import { AutoOpen } from "@/components/form-host";
import { PayBillButton } from "@/components/money/actions";
import { PageBar } from "@/components/money/page-bar";
import { FixedExpensesBanner } from "@/components/recurring";
import { Delta, Empty, Section, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "المصروفات" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; limit?: string; new?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = monthOf(d.today);
  const month = validMonth(sp.month) ? sp.month : "all";
  const list = d.expenses.filter((e) => month === "all" || monthOf(e.spent_at) === month);
  const total = list.reduce((s, e) => s + e.amount, 0);
  const mine = d.expenses.filter((e) => monthOf(e.spent_at) === ym);
  const spent = mine.reduce((s, e) => s + e.amount, 0);
  const upTo = shiftMonths(d.today, -1);
  const before = d.expenses.reduce((s, e) => (monthOf(e.spent_at) === addMonths(ym, -1) && e.spent_at <= upTo ? s + e.amount : s), 0);
  const t = totals(d, (x) => monthOf(x) === ym);
  const bills = d.bills.reduce((s, e) => s + e.amount, 0);
  const fixed = mine.filter((e) => e.monthly);
  const cats = new Map<string, number>();
  for (const e of list) cats.set(e.category || "أخرى", (cats.get(e.category || "أخرى") ?? 0) + e.amount);
  const byCat = [...cats].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const months = [...new Set(d.expenses.map((e) => monthOf(e.spent_at)))].sort().reverse();
  const missing = missingFixed([...d.expenses, ...d.bills], d.today);
  const limit = pageLimit(sp.limit);
  const params = { month: month === "all" ? undefined : month };

  return (
    <>
      <PageBar text="اعرف أين يذهب المال، وما عليك دفعه." actions={<AddButton kind="expense" />} />
      <Stats>
        <StatCard icon={Receipt} tone="bad" label="مصروفات هذا الشهر" value={<Amount n={spent} />} hint={<Delta now={spent} before={before} goodUp={false} note="عن الفترة نفسها" />} />
        <StatCard icon={Repeat} label="منها ثابتة شهريًا" value={<Amount n={fixed.reduce((s, e) => s + e.amount, 0)} />} hint={fixed.length ? count(fixed.length, "expense") : "لا مصروفات ثابتة"} />
        {d.acc ? (
          <>
            <StatCard icon={CalendarClock} tone="warn" label="فواتير لم تُدفع" value={<Amount n={bills} />} hint={d.bills.length ? count(d.bills.length, "bill") : "لا شيء عليك"} href={d.bills.length ? "#bills" : undefined} />
            <StatCard icon={Banknote} tone="navy" label="مع المرتبات" value={<Amount n={t.costs} />} hint={`المرتبات ${fmtNum(t.salaries)}`} href="/money/salaries" />
          </>
        ) : (
          <>
            <StatCard icon={Banknote} tone="ok" label="الدخل هذا الشهر" value={<Amount n={t.income} />} href="/money/dues?tab=payments" hint="من سجل الدفعات" />
            <StatCard icon={TrendingUp} tone="navy" label="الصافي" value={<Amount n={t.profit} />} hint={t.income > 0 ? `${fmtNum((t.profit / t.income) * 100)}٪ من الدخل` : "لا دخل بعد"} />
          </>
        )}
      </Stats>
      {d.bills.length > 0 && (
        <Section flush title="فواتير عليك" hint="لم تُدفع بعد، فلا تدخل في المصروفات." className="mt-5 scroll-mt-20 md:mt-6" id="bills">
          <ul className="divide-y divide-line">
            {d.bills.map((e) => {
              const days = diffDays(e.spent_at, d.today);
              return (
                <li key={e.id} data-row={e.id} className="collapsible">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 py-3 pe-2 ps-4 transition-colors hover:bg-page/60 md:pe-3 md:ps-5">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate font-semibold">{e.title}</p>
                        <p className={`text-[13px] ${days < 0 ? "font-semibold text-bad-ink" : days <= 3 ? "font-semibold text-warn-ink" : "text-ink-3"}`}>{days < 0 ? `كان موعدها ${fmtDateFull(e.spent_at)}` : days === 0 ? "موعدها اليوم" : `موعدها ${fmtDateFull(e.spent_at)}`}</p>
                      </div>
                      <span className="num font-bold whitespace-nowrap">{money(e.amount)}</span>
                      <span className="flex items-center max-sm:basis-full max-sm:justify-end">
                        <PayBillButton bill={e} />
                        <EditButton req={{ kind: "expense", item: e }} label="تعديل الفاتورة" />
                        <DeleteButton kind="expense" id={e.id} title="حذف الفاتورة؟" text={`تُحذف «${e.title}» بقيمة ${money(e.amount)}.`} />
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {missing.length > 0 && (
        <div className="mt-3 md:mt-4">
          <FixedExpensesBanner items={missing.map((x) => ({ title: x.title, amount: x.amount }))} />
        </div>
      )}

      {d.expenses.length === 0 ? (
        <div className="card mt-6">
          <Empty icon={Receipt} title="لا مصروفات مسجلة" text="سجّل اشتراكاتك ومصروفاتك لتعرف صافي ربحك الحقيقي." action={<AddButton kind="expense" />} />
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Section
            flush
            title="السجل"
            hint={`${list.length ? count(list.length, "expense") : "لا مصروفات"} · ${money(total)}`}
            action={<NavSelect base="/money/expenses" params={params} name="month" value={month} label="الشهر" className="w-40" options={[["all", "كل الشهور"], ...months.map((m) => [m, fmtMonth(m)] as [string, string])]} />}
          >
            {list.length === 0 ? (
              <Empty icon={Receipt} title="لا مصروفات في هذا الشهر" />
            ) : (
              <ul className="divide-y divide-line">
                {list.slice(0, limit).map((e) => (
                  <li key={e.id} data-row={e.id} className="collapsible">
                    <div>
                      <div className="flex items-center gap-2 py-2.5 pe-2 ps-4 transition-colors hover:bg-page/60 md:pe-3 md:ps-5">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2">
                            <span className="truncate font-semibold">{e.title}</span>
                            {e.monthly && <span className="badge shrink-0 bg-b-50 text-b-700">ثابت</span>}
                          </p>
                          <p className="text-[13px] text-ink-3">
                            {[fmtDateFull(e.spent_at), e.category || "أخرى", d.acc && e.method && METHOD_LABELS[e.method]].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <span className="num font-bold whitespace-nowrap">{money(e.amount)}</span>
                        <span className="flex">
                          <EditButton req={{ kind: "expense", item: e }} label="تعديل المصروف" />
                          <DeleteButton kind="expense" id={e.id} title="حذف المصروف؟" text={`سيُحذف «${e.title}» بقيمة ${money(e.amount)}.`} />
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <LoadMore base="/money/expenses" params={params} shown={Math.min(limit, list.length)} total={list.length} />
          </Section>
          {byCat.length > 0 && (
            <Section title="حسب التصنيف" hint={month === "all" ? "كل الشهور" : fmtMonth(month)} className="max-xl:order-first">
              <HBars rows={byCat} color={C_OUT} />
            </Section>
          )}
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="expense" />}
    </>
  );
}
