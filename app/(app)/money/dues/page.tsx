import Link from "next/link";
import { Banknote, CircleCheck, Download, HandCoins, PiggyBank, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { dueItems, moneyFilterQuery, moneyScope, parseMoneyFilter } from "@/lib/filters";
import { METHOD_LABELS, STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { addMonths, diffDays, fmtDateFull, fmtMonth, fmtNum, money, monthOf, shiftMonths } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { AddButton, EditButton } from "@/components/add-buttons";
import { Amount } from "@/components/count-up";
import { DeleteButton } from "@/components/delete-button";
import { FilterChips, LoadMore, NavSelect } from "@/components/filters";
import { AutoOpen } from "@/components/form-host";
import { PageBar } from "@/components/money/page-bar";
import { PayButton } from "@/components/pay-button";
import { Badge, Delta, Empty, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "التحصيل" };

export default async function DuesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const f = parseMoneyFilter(sp);
  const { ids, payments } = moneyScope(d, f);
  const tab = sp.tab === "payments" ? "payments" : "dues";
  const dues = dueItems(d, ids);
  const ym = monthOf(d.today);
  const lm = addMonths(ym, -1);
  const mine = d.payments.filter((p) => ids.has(p.client_id));
  const thisMonth = mine.reduce((s, p) => (monthOf(p.paid_at) === ym ? s + p.amount : s), 0);
  const upTo = shiftMonths(d.today, -1); // مقارنة عادلة: الأيام نفسها من الشهر الماضي
  const lastSame = mine.reduce((s, p) => (monthOf(p.paid_at) === lm && p.paid_at <= upTo ? s + p.amount : s), 0);
  const owed = dues.reduce((s, x) => s + x.remaining, 0);
  const delivered = dues.filter((x) => x.status === "done");
  const deliveredOwed = delivered.reduce((s, x) => s + x.remaining, 0);
  const advance = [...ids].reduce((s, id) => s + (d.ledgers.get(id)?.advance ?? 0), 0);
  const months = [...new Set(d.payments.map((p) => monthOf(p.paid_at)))].sort().reverse();
  const limit = pageLimit(sp.limit);
  const params = { client: f.client, month: f.month === "all" ? undefined : f.month, tab: tab === "payments" ? tab : undefined };
  const name = (id: string) => d.clientMap.get(id)?.name ?? "";
  const titleOf = new Map([...d.tasks.map((t) => [t.id, t.title] as const), ...d.packages.map((k) => [k.id, `باقة: ${k.name}`] as const)]);
  const late = (x: (typeof dues)[number]) => !!x.due && x.status !== "done" && diffDays(x.due, d.today) < 0;

  return (
    <>
      <PageBar
        text="ما حُصّل، وما هو مستحق، وعلى مَن."
        actions={
          <>
            <a href={`/api/export/money?${moneyFilterQuery(f)}`} className="btn btn-secondary" download>
              <Download className="size-[18px]" aria-hidden /> تصدير إكسل
            </a>
            <AddButton kind="payment" defaults={{ client: f.client }} />
          </>
        }
      />
      <Stats>
        <StatCard icon={Banknote} tone="ok" label="محصَّل هذا الشهر" value={<Amount n={thisMonth} />} hint={<Delta now={thisMonth} before={lastSame} note="عن الفترة نفسها" />} />
        <StatCard icon={Wallet} tone="warn" label="إجمالي المستحق" value={<Amount n={owed} />} hint={dues.length ? `على ${count(dues.length, "item")}` : "لا شيء مستحق"} />
        <StatCard icon={HandCoins} tone="bad" label="سُلّم ولم يُدفع" value={<Amount n={deliveredOwed} />} hint={delivered.length ? `${count(delivered.length, "item")}، الأولى بالمتابعة` : "كل ما سُلّم مدفوع"} />
        <StatCard icon={PiggyBank} label="أرصدة مقدّمة" value={<Amount n={advance} />} hint="دفعات تسبق العمل" />
      </Stats>

      <div className="mb-4 mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <FilterChips base="/money/dues" params={params} name="tab" label="القسم" current={tab} options={[["dues", `المستحقات (${fmtNum(dues.length)})`], ["payments", "سجل الدفعات"]]} />
        <div className={`grid gap-2 md:flex ${tab === "payments" ? "grid-cols-2" : ""}`}>
          <NavSelect base="/money/dues" params={params} name="client" value={f.client ?? ""} label="العميل" className="md:w-52" options={[["", "كل العملاء"], ...d.clients.map((c) => [c.id, c.name] as [string, string])]} />
          {tab === "payments" && <NavSelect base="/money/dues" params={params} name="month" value={f.month} label="الشهر" className="md:w-44" options={[["all", "كل الشهور"], ...months.map((m) => [m, fmtMonth(m)] as [string, string])]} />}
        </div>
      </div>

      {tab === "dues" ? (
        dues.length === 0 ? (
          <div className="card">
            <Empty icon={CircleCheck} title="لا مستحقات" text="كل البنود مدفوعة بالكامل." />
          </div>
        ) : (
          <div key="dues" className="card overflow-hidden animate-rise">
            <ul className="divide-y divide-line">
              <li className="hidden bg-page/70 lg:grid lg:grid-cols-[minmax(0,1fr)_120px_96px_96px_96px_132px] lg:items-center" aria-hidden>
                {["البند", "الحالة", "السعر", "المدفوع", "المتبقي", ""].map((h, i) => (
                  <span key={i} className={`th ${i >= 2 && i < 5 ? "!text-end" : ""}`}>
                    {h}
                  </span>
                ))}
              </li>
              {dues.slice(0, limit).map((x) => (
                <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-page/60 lg:grid-cols-[minmax(0,1fr)_120px_96px_96px_96px_132px] lg:gap-0 lg:px-0 lg:py-3">
                  <div className="min-w-0 lg:px-4">
                    <span className="block font-semibold break-words lg:truncate">{x.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
                      <Link href={`/clients/${x.client_id}`} className="max-w-full truncate hover:text-b-700">
                        {name(x.client_id)}
                      </Link>
                      {late(x) && <span className="font-semibold text-bad-ink">متأخرة</span>}
                    </span>
                  </div>
                  <span className="num text-end lg:order-3 lg:px-4 lg:text-sm">
                    <span className="block font-bold text-warn-ink lg:hidden">{money(x.remaining)}</span>
                    <span className="block text-xs text-ink-3 lg:hidden">من {fmtNum(x.price)}</span>
                    <span className="max-lg:hidden">{fmtNum(x.price)}</span>
                  </span>
                  <span className="lg:order-2 lg:px-4">
                    <Badge className={STATUS_COLORS[x.status]}>{x.kind === "package" && x.status !== "done" ? "باقة جارية" : STATUS_LABELS[x.status]}</Badge>
                  </span>
                  <span className="num order-4 hidden px-4 text-end text-sm text-ink-2 lg:block">{fmtNum(x.paid)}</span>
                  <span className="num order-5 hidden px-4 text-end text-sm font-bold text-warn-ink lg:block">{fmtNum(x.remaining)}</span>
                  <span className="text-end lg:order-6 lg:px-3">
                    <PayButton client={x.client_id} target={x.id} amount={x.remaining} label="تم الدفع" />
                  </span>
                </li>
              ))}
            </ul>
            <LoadMore base="/money/dues" params={params} shown={Math.min(limit, dues.length)} total={dues.length} />
          </div>
        )
      ) : payments.length === 0 ? (
        <div className="card">
          <Empty icon={Banknote} title="لا دفعات هنا" text="غيّر العميل أو الشهر، أو سجّل دفعة جديدة." action={<AddButton kind="payment" className="btn btn-soft" defaults={{ client: f.client }} />} />
        </div>
      ) : (
        <div key="payments" className="card overflow-hidden animate-rise">
          <p className="flex items-center justify-between border-b border-line bg-page/70 px-4 py-3 text-sm font-semibold md:px-5">
            <span className="text-ink-2">{count(payments.length, "payment")}</span>
            <span className="num">{money(payments.reduce((s, p) => s + p.amount, 0))}</span>
          </p>
          <ul className="divide-y divide-line">
            {payments.slice(0, limit).map((p) => {
              const item = titleOf.get(p.task_id ?? p.package_id ?? "");
              return (
                <li key={p.id} data-row={p.id} className="collapsible">
                  <div>
                    <div className="flex items-center gap-3 py-3 pe-2 ps-4 transition-colors hover:bg-page/60 md:pe-3 md:ps-5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ok-bg text-ok-ink max-sm:hidden">
                        <Banknote className="size-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{name(p.client_id)}</p>
                        <p className="truncate text-[13px] text-ink-3">{[item ?? "دفعة عامة", p.note].filter(Boolean).join(" · ")}</p>
                        <p className="text-[13px] text-ink-3">
                          {fmtDateFull(p.paid_at)} · {METHOD_LABELS[p.method]}
                        </p>
                      </div>
                      <span className="num font-bold whitespace-nowrap text-ok-ink">{money(p.amount)}</span>
                      <span className="flex max-sm:flex-col">
                        <EditButton req={{ kind: "payment", item: p, itemTitle: item }} label="تعديل الدفعة" />
                        <DeleteButton kind="payment" id={p.id} title="حذف الدفعة؟" text={`سيُحذف تسجيل دفعة ${money(p.amount)} من ${name(p.client_id)}، ويعود المبلغ إلى المستحقات.`} />
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <LoadMore base="/money/dues" params={params} shown={Math.min(limit, payments.length)} total={payments.length} />
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="payment" />}
    </>
  );
}
