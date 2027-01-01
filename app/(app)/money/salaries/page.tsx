import Link from "next/link";
import { ArrowLeft, Banknote, CircleCheck, Gift, HandCoins, Hourglass, MinusCircle, Plus, UsersRound } from "lucide-react";
import { owedAdvances, payroll, payrollDue, type PayrollRow } from "@/lib/accounts";
import { ENTRY_LABELS, METHOD_LABELS } from "@/lib/constants";
import { getData } from "@/lib/data";
import { fmtDate, fmtMonth, fmtNum, money, monthOf, round2, validMonth } from "@/lib/format";
import { count } from "@/lib/plural";
import type { StaffEntry } from "@/lib/types";
import { AddButton, EditButton } from "@/components/add-buttons";
import { Amount } from "@/components/count-up";
import { DeleteButton } from "@/components/delete-button";
import { PayAllButton, PaySalaryButton, StaffMenu, StoppedMenu } from "@/components/money/actions";
import { MonthNav } from "@/components/money/month-nav";
import { NeedsUpdate, PageBar } from "@/components/money/page-bar";
import { Avatar, Badge, Empty, Section, StatCard, Stats } from "@/components/ui";

export const metadata = { title: "المرتبات" };

const sum = (rows: PayrollRow[], f: (r: PayrollRow) => number) => round2(rows.reduce((s, r) => s + f(r), 0));

export default async function SalariesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  if (!d.acc) return <NeedsUpdate what="المرتبات" />;
  const ym = monthOf(d.today);
  const month = validMonth(sp.month) && sp.month <= ym ? sp.month : ym;
  const rows = payroll(d, month);
  const open = rows.filter((r) => !r.slip);
  const due = payrollDue(d, d.today);
  const linked = new Set(d.staff.map((s) => s.member_id));
  const missing = (d.team ?? []).filter((m) => m.active && !linked.has(m.id));
  const owed = owedAdvances(d.payslips, d.entries);
  const stopped = d.staff.filter((s) => !s.active);
  const entries = d.entries.filter((e) => e.month === month);
  const months = [...new Set([ym, ...d.payslips.map((p) => p.month), ...d.staff.map((s) => monthOf(s.started_on))])].filter((m) => m <= ym).sort().reverse();
  const name = new Map(d.staff.map((s) => [s.id, s.name]));
  const totalOwed = round2([...owed.values()].reduce((s, x) => s + Math.max(0, x), 0));

  if (!d.staff.length)
    return (
      <div className="card">
        <Empty
          icon={UsersRound}
          title="لا مرتبات بعد"
          text="أضف كل من يتقاضى مرتبًا مرة واحدة، وبعدها نحسب لك كل شهر: الراتب والمكافآت والخصومات والسلف، وتصرفها بضغطة."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {missing.slice(0, 6).map((m) => (
                <AddButton key={m.id} kind="staff" label={m.name} defaults={{ member: m.id }} className="btn btn-soft max-w-full" />
              ))}
              <AddButton kind="staff" />
            </div>
          }
        />
      </div>
    );

  return (
    <>
      <PageBar
        text={<MonthNav base="/money/salaries" month={month} months={months} last={ym} />}
        actions={
          <>
            <AddButton kind="staff" className="btn btn-secondary" />
            {open.length > 1 && <PayAllButton month={month} n={open.length} total={sum(open, (r) => r.net)} />}
          </>
        }
      />
      {due && due.month !== month && (
        <Link href={due.month === ym ? "/money/salaries" : `/money/salaries?month=${due.month}`} className="mb-4 flex items-center gap-3 rounded-2xl border border-[color:var(--color-b-200)] bg-b-50 px-4 py-3 text-sm font-semibold text-b-800 transition hover:bg-b-100">
          <Hourglass className="size-5 shrink-0" aria-hidden />
          <span className="flex-1">
            مرتبات {fmtMonth(due.month)} لم تُصرف كلها: {count(due.rows.length, "salary")} بإجمالي {money(due.total)}
          </span>
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
        </Link>
      )}
      <Stats>
        <StatCard icon={Banknote} tone="navy" label="تكلفة الشهر" value={<Amount n={sum(rows, (r) => r.base + r.bonus - r.deduction)} />} hint={rows.length ? count(rows.length, "salary") : "لا مرتبات"} />
        <StatCard icon={CircleCheck} tone="ok" label="صُرف" value={<Amount n={sum(rows.filter((r) => r.slip), (r) => r.net)} />} hint={`${fmtNum(rows.length - open.length)} من ${fmtNum(rows.length)}`} />
        <StatCard icon={Hourglass} tone="warn" label="باقٍ للصرف" value={<Amount n={sum(open, (r) => r.net)} />} hint={open.length ? count(open.length, "salary") : "صُرف الكل"} />
        <StatCard icon={HandCoins} label="سلف لم تُخصم" value={<Amount n={totalOwed} />} hint="تُخصم من المرتبات القادمة" />
      </Stats>

      <div className="mt-5 space-y-5 md:mt-6 md:space-y-6">
        {rows.length ? (
          <ul className="card divide-y divide-line overflow-hidden">
            {rows.map((r) => (
              <StaffRow key={r.staff.id} r={r} />
            ))}
          </ul>
        ) : (
          <div className="card">
            <Empty icon={Banknote} title={`لا مرتبات في ${fmtMonth(month)}`} text="لم يبدأ أحد العمل قبل هذا الشهر." />
          </div>
        )}

        {missing.length > 0 && (
          <div className="rounded-2xl border border-dashed border-line-2 p-4">
            <p className="text-sm font-semibold">موظفون في الفريق بلا مرتب محدد</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {missing.map((m) => (
                <AddButton key={m.id} kind="staff" label={m.name} defaults={{ member: m.id }} className="btn btn-secondary btn-sm max-w-full" />
              ))}
            </div>
          </div>
        )}

        {entries.length > 0 && (
          <Section flush title="السلف والمكافآت والخصومات" hint={fmtMonth(month)}>
            <ul className="divide-y divide-line">
              {entries.map((e) => (
                <EntryRow key={e.id} e={e} name={name.get(e.staff_id) ?? "موظف"} locked={e.kind !== "advance" && rows.some((r) => r.slip && r.staff.id === e.staff_id)} />
              ))}
            </ul>
          </Section>
        )}

        {stopped.length > 0 && (
          <details className="card group">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 font-semibold md:px-5">
              متوقفون ({fmtNum(stopped.length)}) <Plus className="size-4 text-ink-3 transition-transform group-open:rotate-45" aria-hidden />
            </summary>
            <ul className="divide-y divide-line border-t border-line">
              {stopped.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
                  <Avatar name={s.name} className="size-9 opacity-50" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    {(owed.get(s.id) ?? 0) > 0 && <span className="block text-[13px] text-warn-ink">عليه سلف {money(owed.get(s.id)!)}</span>}
                  </span>
                  <StoppedMenu s={s} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}

/** موظف في كشف الشهر: كيف حُسب ما يستلمه، وزر الصرف */
function StaffRow({ r }: { r: PayrollRow }) {
  const parts = [
    ["الراتب", r.base, ""],
    ["مكافآت", r.bonus, "+"],
    ["خصومات", r.deduction, "−"],
    ["سلف", r.advance, "−"],
  ].filter(([, v], i) => i === 0 || v) as [string, number, string][];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-4 md:px-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_130px_150px_40px]" data-staff={r.staff.id}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={r.staff.name} className="size-11" />
        <div className="min-w-0">
          <p className="truncate font-bold">{r.staff.name}</p>
          <p className="truncate text-[13px] text-ink-3">{r.staff.title || (r.slip ? `صُرف ${fmtDate(r.slip.paid_at)}` : "راتب شهري")}</p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] max-lg:order-3 max-lg:col-span-2">
        {parts.map(([k, v, sign]) => (
          <div key={k}>
            <dt className="inline text-ink-3">{k} </dt>
            <dd className="num inline font-semibold">
              {sign}
              {fmtNum(v, 2)}
            </dd>
          </div>
        ))}
        {!r.slip && r.owed > r.advance && (
          <div className="text-warn-ink">
            <dt className="inline">يبقى عليه </dt>
            <dd className="num inline font-semibold">{fmtNum(round2(r.owed - r.advance), 2)}</dd>
          </div>
        )}
      </dl>
      <p className="num text-lg font-bold whitespace-nowrap max-lg:order-4 lg:text-end">{money(r.net)}</p>
      <div className="max-lg:order-5 lg:text-end">{r.slip ? <Badge className="bg-ok-bg text-ok-ink">{`صُرف ${fmtDate(r.slip.paid_at)} · ${METHOD_LABELS[r.slip.method]}`}</Badge> : <PaySalaryButton row={r} />}</div>
      <div className="justify-self-end max-lg:order-2 max-lg:-me-2">
        <StaffMenu row={r} />
      </div>
    </li>
  );
}

function EntryRow({ e, name, locked }: { e: StaffEntry; name: string; locked: boolean }) {
  const [Icon, tone] = e.kind === "advance" ? ([HandCoins, "bg-warn-bg text-warn-ink"] as const) : e.kind === "bonus" ? ([Gift, "bg-ok-bg text-ok-ink"] as const) : ([MinusCircle, "bg-bad-bg text-bad-ink"] as const);
  return (
    <li data-row={e.id} className="collapsible">
      <div>
        <div className="flex items-center gap-3 py-3 pe-2 ps-4 md:pe-3 md:ps-5">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{name}</p>
            <p className="text-[13px] text-ink-3">{[ENTRY_LABELS[e.kind], fmtDate(e.on_date), e.kind === "advance" && METHOD_LABELS[e.method], e.note, locked && "ضمن مرتب صُرف"].filter(Boolean).join(" · ")}</p>
          </div>
          <span className="num font-bold whitespace-nowrap">{money(e.amount)}</span>
          <span className="flex w-20 shrink-0 justify-end max-sm:w-10 max-sm:flex-col">
            {!locked && (
              <>
                <EditButton req={{ kind: "entry", item: e }} label={`تعديل ${ENTRY_LABELS[e.kind]}`} />
                <DeleteButton kind="entry" id={e.id} title="حذف الحركة؟" text={`تُحذف ${ENTRY_LABELS[e.kind]} ${name} بقيمة ${money(e.amount)}.`} />
              </>
            )}
          </span>
        </div>
      </div>
    </li>
  );
}
