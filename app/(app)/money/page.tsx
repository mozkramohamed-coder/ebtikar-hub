import Link from "next/link";
import { Banknote, Download, HandCoins, PiggyBank, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { dueOpts, formOpts } from "@/lib/view";
import { dueItems, moneyFilterQuery, moneyScope, parseMoneyFilter } from "@/lib/filters";
import { METHOD_LABELS, STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { addMonths, diffDays, fmtDate, fmtMonth, fmtNum, money, monthOf } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { DeleteButton } from "@/components/delete-button";
import { FilterChips, LoadMore, pageLimit } from "@/components/filter-chips";
import { PayRemaining } from "@/components/pay-remaining";
import { Badge, Empty, PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "المالية" };

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ client?: string; month?: string; tab?: string; limit?: string; new?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const f = parseMoneyFilter(sp);
  const { ids, payments } = moneyScope(d, f);
  const tab = sp.tab === "payments" ? "payments" : "dues";
  const dues = dueItems(d, ids);
  const ym = monthOf(d.today);
  const thisMonth = d.payments.filter((p) => monthOf(p.paid_at) === ym && ids.has(p.client_id)).reduce((s, p) => s + p.amount, 0);
  const lastMonth = d.payments.filter((p) => monthOf(p.paid_at) === addMonths(ym, -1) && ids.has(p.client_id)).reduce((s, p) => s + p.amount, 0);
  const owed = dues.reduce((s, x) => s + x.remaining, 0);
  const deliveredOwed = dues.filter((x) => x.status === "done").reduce((s, x) => s + x.remaining, 0);
  const advance = [...ids].reduce((s, id) => s + (d.ledgers.get(id)?.advance ?? 0), 0);
  const months = [...new Set(d.payments.map((p) => monthOf(p.paid_at)))].sort().reverse().slice(0, 18);
  const limit = pageLimit(sp.limit);
  const params = { client: f.client, month: f.month, tab };
  const name = (id: string) => d.clientMap.get(id)?.name ?? "";
  const titleOf = new Map([...d.tasks.map((t) => [t.id, t.title] as const), ...d.packages.map((k) => [k.id, `باقة: ${k.name}`] as const)]);

  return (
    <>
      <PageHeader
        title="المالية"
        subtitle="ما حُصّل، وما هو مستحق، ولمن."
        actions={
          <>
            <a href={`/api/export/money?${moneyFilterQuery(f)}`} className="btn btn-secondary" download>
              <Download className="size-[18px]" /> تصدير إكسل
            </a>
            <AddButton kind="payment" clients={formOpts(d).clients} dues={dueOpts(d)} today={d.today} defaultClient={f.client} autoOpen={sp.new === "1"} />
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard icon={Banknote} tone="ok" label="محصَّل هذا الشهر" value={money(thisMonth)} hint={lastMonth ? `الشهر الماضي ${fmtNum(lastMonth)}` : undefined} />
        <StatCard icon={Wallet} tone="warn" label="إجمالي المستحق" value={money(owed)} hint={`${fmtNum(dues.length)} بند`} />
        <StatCard icon={HandCoins} tone="bad" label="سُلّم ولم يُدفع" value={money(deliveredOwed)} hint="الأولى بالمتابعة" />
        <StatCard icon={PiggyBank} label="أرصدة مقدّمة" value={money(advance)} />
      </div>

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-3">
        <FilterChips base="/money" params={params} name="tab" current={tab} options={[["dues", `المستحقات (${fmtNum(dues.length)})`], ["payments", "سجل الدفعات"]]} />
        <form action="/money" className="ms-auto flex flex-wrap gap-2">
          <input type="hidden" name="tab" value={tab} />
          <select name="client" defaultValue={f.client ?? ""} className="field-input h-9 w-auto rounded-full text-sm" aria-label="العميل">
            <option value="">كل العملاء</option>
            {d.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {tab === "payments" && (
            <select name="month" defaultValue={f.month} className="field-input h-9 w-auto rounded-full text-sm" aria-label="الشهر">
              <option value="all">كل الشهور</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {fmtMonth(m)}
                </option>
              ))}
            </select>
          )}
          <button className="btn btn-soft btn-sm">تطبيق</button>
        </form>
      </div>

      {tab === "dues" ? (
        dues.length === 0 ? (
          <div className="card">
            <Empty icon={Wallet} title="لا توجد مستحقات" text="كل البنود مدفوعة بالكامل." />
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-page/60">
                  <tr>
                    <th className="th">البند</th>
                    <th className="th">الحالة</th>
                    <th className="th text-end">السعر</th>
                    <th className="th text-end">المدفوع</th>
                    <th className="th text-end">المتبقي</th>
                    <th className="th"><span className="sr-only">إجراء</span></th>
                  </tr>
                </thead>
                <tbody>
                  {dues.slice(0, limit).map((x) => (
                    <tr key={x.id} className="hover:bg-page/50">
                      <td className="td">
                        <span className="block font-semibold">{x.title}</span>
                        <Link href={`/clients/${x.client_id}`} className="text-[13px] text-ink-3 hover:text-b-700">
                          {name(x.client_id)}
                        </Link>
                        {x.due && diffDays(x.due, d.today) < 0 && x.status !== "done" && <span className="ms-2 text-xs text-bad-ink">متأخرة</span>}
                      </td>
                      <td className="td">
                        <Badge className={STATUS_COLORS[x.status]}>{STATUS_LABELS[x.status]}</Badge>
                      </td>
                      <td className="td num text-end">{fmtNum(x.price)}</td>
                      <td className="td num text-end text-ink-2">{fmtNum(x.paid)}</td>
                      <td className="td num text-end font-bold text-warn-ink">{fmtNum(x.remaining)}</td>
                      <td className="td text-end">
                        <PayRemaining clientId={x.client_id} itemKey={x.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <LoadMore base="/money" params={params} shown={Math.min(limit, dues.length)} total={dues.length} />
          </div>
        )
      ) : payments.length === 0 ? (
        <div className="card">
          <Empty icon={Banknote} title="لا دفعات في هذه الفترة" />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {payments.slice(0, limit).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ok-bg text-ok-ink">
                  <Banknote className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name(p.client_id)}</p>
                  <p className="truncate text-[13px] text-ink-3">
                    {fmtDate(p.paid_at)} · {METHOD_LABELS[p.method]} · {p.task_id ? titleOf.get(p.task_id) : p.package_id ? titleOf.get(p.package_id) : "دفعة عامة"}
                    {p.note && ` · ${p.note}`}
                  </p>
                </div>
                <span className="num font-bold text-ok-ink">{money(p.amount)}</span>
                <DeleteButton kind="payment" id={p.id} title="حذف الدفعة؟" text={`سيُحذف تسجيل دفعة ${money(p.amount)} من ${name(p.client_id)}.`} />
              </li>
            ))}
          </ul>
          <LoadMore base="/money" params={params} shown={Math.min(limit, payments.length)} total={payments.length} />
        </div>
      )}
    </>
  );
}
