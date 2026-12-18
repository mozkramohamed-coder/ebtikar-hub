import { Receipt, Repeat } from "lucide-react";
import { getData } from "@/lib/data";
import { addMonths, fmtDate, fmtMonth, fmtNum, money, monthOf } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { DeleteButton } from "@/components/delete-button";
import { LoadMore, pageLimit } from "@/components/filter-chips";
import { Empty, PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "المصروفات" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; limit?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = monthOf(d.today);
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : "all";
  const list = d.expenses.filter((e) => month === "all" || monthOf(e.spent_at) === month);
  const sumM = (m: string) => d.expenses.filter((e) => monthOf(e.spent_at) === m).reduce((s, e) => s + e.amount, 0);
  const income = d.payments.filter((p) => monthOf(p.paid_at) === ym).reduce((s, p) => s + p.amount, 0);
  const monthlyFixed = d.expenses.filter((e) => e.monthly && monthOf(e.spent_at) === ym).reduce((s, e) => s + e.amount, 0);
  const byCat = Object.entries(
    d.expenses.filter((e) => monthOf(e.spent_at) === ym).reduce<Record<string, number>>((a, e) => ((a[e.category || "أخرى"] = (a[e.category || "أخرى"] ?? 0) + e.amount), a), {}),
  ).sort((a, b) => b[1] - a[1]);
  const total = byCat.reduce((s, [, v]) => s + v, 0);
  const months = [...new Set(d.expenses.map((e) => monthOf(e.spent_at)))].sort().reverse();
  const limit = pageLimit(sp.limit);

  return (
    <>
      <PageHeader title="المصروفات" subtitle="اعرف أين يذهب المال، وكم يبقى لك فعلًا." actions={<AddButton kind="expense" today={d.today} />} />
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard icon={Receipt} tone="bad" label="مصروفات هذا الشهر" value={money(sumM(ym))} hint={`الشهر الماضي ${fmtNum(sumM(addMonths(ym, -1)))}`} />
        <StatCard icon={Repeat} label="ثابتة شهريًا" value={money(monthlyFixed)} />
        <StatCard tone="ok" label="الدخل هذا الشهر" value={money(income)} />
        <StatCard tone="navy" label="الصافي" value={money(income - sumM(ym))} />
      </div>

      {byCat.length > 0 && (
        <div className="card mt-6 p-5">
          <h2 className="mb-4 text-lg font-bold">توزيع مصروفات {fmtMonth(ym)}</h2>
          <ul className="space-y-3">
            {byCat.map(([c, v]) => (
              <li key={c}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{c}</span>
                  <span className="num text-ink-2">
                    {fmtNum(v)} ج.م · {fmtNum((v / total) * 100)}٪
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-2">
                  <div className="h-2 rounded-full bg-b-500" style={{ width: `${(v / total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">السجل</h2>
        <form action="/expenses" className="flex gap-2">
          <select name="month" defaultValue={month} className="field-input h-9 w-auto rounded-full text-sm" aria-label="الشهر">
            <option value="all">كل الشهور</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {fmtMonth(m)}
              </option>
            ))}
          </select>
          <button className="btn btn-soft btn-sm">تطبيق</button>
        </form>
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={Receipt} title="لا مصروفات مسجلة" text="سجّل اشتراكاتك ومصروفاتك لتعرف صافي ربحك الحقيقي." action={<AddButton kind="expense" today={d.today} />} />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {list.slice(0, limit).map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {e.title} {e.monthly && <span className="badge ms-1 bg-b-50 text-b-700">شهري</span>}
                  </p>
                  <p className="text-[13px] text-ink-3">
                    {fmtDate(e.spent_at)} · {e.category || "أخرى"}
                  </p>
                </div>
                <span className="num font-bold text-bad-ink">{money(e.amount)}</span>
                <DeleteButton kind="expense" id={e.id} title="حذف المصروف؟" text={`سيُحذف «${e.title}» نهائيًا.`} />
              </li>
            ))}
          </ul>
          <LoadMore base="/expenses" params={{ month }} shown={Math.min(limit, list.length)} total={list.length} />
        </div>
      )}
    </>
  );
}
