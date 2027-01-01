import { Building2, Coins, Download, Info, Smartphone, Wallet, Zap } from "lucide-react";
import { balances, balancesReady, bookMonths, journal, JOURNAL_LABELS, type JournalKind } from "@/lib/accounts";
import { METHODS, WALLET_LABELS } from "@/lib/constants";
import { getData } from "@/lib/data";
import { fmtMonth, money, monthOf, round2, validMonth } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import type { Method } from "@/lib/types";
import { AddButton } from "@/components/add-buttons";
import { Amount } from "@/components/count-up";
import { LoadMore, NavSelect } from "@/components/filters";
import { BalancesButton } from "@/components/money/actions";
import { JournalList } from "@/components/money/journal-list";
import { NeedsUpdate, PageBar } from "@/components/money/page-bar";
import { Empty, Section, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "الخزنة" };

const ICONS = { cash: Wallet, vodafone: Smartphone, instapay: Zap, bank: Building2 } satisfies Record<Method, unknown>;
const KINDS = Object.keys(JOURNAL_LABELS) as JournalKind[];

export default async function CashPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  if (!d.acc) return <NeedsUpdate what="الخزنة" />;
  const month = validMonth(sp.month) ? sp.month : "all";
  const method = METHODS.includes(sp.method as Method) ? (sp.method as Method) : "";
  const kind = KINDS.includes(sp.kind as JournalKind) ? (sp.kind as JournalKind) : "";
  const all = journal(d, (id) => d.clientMap.get(id)?.name ?? "");
  const rows = all.filter((r) => (month === "all" || monthOf(r.date) === month) && (!method || r.method === method || r.to === method) && (!kind || r.kind === kind));
  const flow = rows.filter((r) => r.kind !== "transfer" && r.kind !== "adjust");
  const came = round2(flow.reduce((s, r) => s + Math.max(0, r.amount), 0));
  const went = round2(flow.reduce((s, r) => s - Math.min(0, r.amount), 0));
  const bal = balances(d);
  const ready = balancesReady(d.moves);
  const limit = pageLimit(sp.limit);
  const params = { month: month === "all" ? undefined : month, method: method || undefined, kind: kind || undefined };
  const used = new Set(all.map((r) => r.kind));
  const query = new URLSearchParams(month === "all" ? {} : { month });

  return (
    <>
      <PageBar
        text="ما معك في كل مكان، وكل حركة دخلت أو خرجت."
        actions={
          <>
            {ready && <BalancesButton now={bal} />}
            <AddButton kind="move" />
          </>
        }
      />
      {ready ? (
        <Stats>
          {METHODS.map((m) => (
            <StatCard key={m} icon={ICONS[m]} tone={bal[m] < 0 ? "bad" : "b"} label={WALLET_LABELS[m]} value={<Amount n={bal[m]} />} hint={bal[m] < 0 ? "بالسالب؛ راجع الحركات أو صحّح الرصيد" : undefined} href={`/money/cash?method=${m}`} />
          ))}
        </Stats>
      ) : (
        <div className="card flex flex-wrap items-center gap-4 border-[color:var(--color-b-200)] bg-b-50 p-4 md:p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-b-600 text-white">
            <Info className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-bold">ابدأ بما معك الآن</p>
            <p className="text-sm leading-6 text-ink-2">اكتب المبلغ الموجود نقدًا وفي البنك والمحافظ مرة واحدة، ثم يتغير الرصيد وحده مع كل حركة.</p>
          </div>
          <BalancesButton now={bal} label="كتابة الأرصدة" className="btn btn-primary max-sm:w-full" />
        </div>
      )}

      <div className="mb-4 mt-6 grid grid-cols-2 gap-2 md:flex">
        <NavSelect base="/money/cash" params={params} name="month" value={month} label="الشهر" className="md:w-44" options={[["all", "كل الشهور"], ...bookMonths(d, d.today).map((m) => [m, fmtMonth(m)] as [string, string])]} />
        <NavSelect base="/money/cash" params={params} name="method" value={method} label="المكان" className="md:w-44" options={[["", "كل الأماكن"], ...METHODS.map((m) => [m, WALLET_LABELS[m]] as [string, string])]} />
        <NavSelect base="/money/cash" params={params} name="kind" value={kind} label="النوع" className="md:w-48" options={[["", "كل الحركات"], ...KINDS.filter((k) => used.has(k) || k === kind).map((k) => [k, JOURNAL_LABELS[k]] as [string, string])]} />
        <a href={`/api/export/money?${query}`} className="btn btn-secondary btn-sm !rounded-full md:ms-auto" download>
          <Download className="size-4" aria-hidden /> تصدير إكسل
        </a>
      </div>

      <Section flush title="الحركات" hint={rows.length ? `${count(rows.length, "move")} · دخل ${money(came)} · خرج ${money(went)}` : undefined}>
        {rows.length ? <JournalList rows={rows.slice(0, limit)} d={d} edit /> : <Empty icon={Coins} title="لا حركات هنا" text="غيّر التصفية، أو سجّل دفعة أو مصروفًا ليظهر هنا." />}
        <LoadMore base="/money/cash" params={params} shown={Math.min(limit, rows.length)} total={rows.length} />
      </Section>
    </>
  );
}
