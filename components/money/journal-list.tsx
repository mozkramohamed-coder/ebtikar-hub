import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, HandCoins, PiggyBank, ReceiptText, Scale, TrendingUp, Wallet, type LucideIcon } from "lucide-react";
import { JOURNAL_LABELS, type JournalKind, type JournalRow } from "@/lib/accounts";
import { WALLET_LABELS } from "@/lib/constants";
import type { Data } from "@/lib/data";
import { fmtDateFull, fmtNum, monthOf } from "@/lib/format";
import { EditButton } from "../add-buttons";
import { DeleteButton } from "../delete-button";
import Link from "next/link";

const ICONS: Record<JournalKind, LucideIcon> = { payment: HandCoins, income: TrendingUp, expense: ReceiptText, salary: Banknote, advance: Banknote, draw: Wallet, deposit: PiggyBank, transfer: ArrowLeftRight, adjust: Scale };

/** سجل حركات المال. الإشارة والسهم معًا، فلا يعتمد الفهم على اللون وحده */
export function JournalList({ rows, d, edit = false }: { rows: JournalRow[]; d: Data; edit?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => {
        const Icon = ICONS[r.kind];
        const neutral = r.kind === "transfer" || r.kind === "adjust";
        const up = r.amount > 0;
        const tone = neutral ? "bg-surface-2 text-ink-2" : up ? "bg-ok-bg text-ok-ink" : "bg-bad-bg text-bad-ink";
        const about = [JOURNAL_LABELS[r.kind] !== r.title && JOURNAL_LABELS[r.kind], r.note].filter(Boolean).join(" · ");
        return (
          <li key={`${r.kind}${r.id}`} data-row={r.id} className="collapsible">
            <div>
              <div className={`flex items-center gap-3 py-3 ps-4 transition-colors hover:bg-page/60 md:ps-5 ${edit ? "pe-2 md:pe-3" : "pe-4 md:pe-5"}`}>
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.title}</p>
                  {about && <p className="truncate text-[13px] text-ink-3">{about}</p>}
                  <p className="truncate text-[13px] text-ink-3">
                    {fmtDateFull(r.date)} · {r.to ? `${WALLET_LABELS[r.method]} ← ${WALLET_LABELS[r.to]}` : WALLET_LABELS[r.method]}
                  </p>
                </div>
                <span className={`num flex shrink-0 items-center gap-1 font-bold whitespace-nowrap ${neutral ? "text-ink-2" : up ? "text-ok-ink" : "text-bad-ink"}`}>
                  {r.kind !== "transfer" && (up ? <ArrowDownLeft className="size-4" aria-label="دخل" /> : <ArrowUpRight className="size-4" aria-label="خرج" />)}
                  {fmtNum(Math.abs(r.amount), 2)}
                </span>
                {edit && <RowActions r={r} d={d} />}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function RowActions({ r, d }: { r: JournalRow; d: Data }) {
  const amount = `${fmtNum(Math.abs(r.amount), 2)} ج.م`;
  const box = "flex w-20 shrink-0 justify-end max-sm:w-10 max-sm:flex-col";
  const move = d.moves.find((m) => m.id === r.id);
  if (move)
    return (
      <span className={box}>
        {move.kind !== "adjust" && <EditButton req={{ kind: "move", item: move }} label="تعديل الحركة" />}
        <DeleteButton kind="move" id={r.id} title="حذف الحركة؟" text={`تُحذف «${r.title}» بقيمة ${amount} ويتغير رصيد الخزنة.`} />
      </span>
    );
  const payment = r.kind === "payment" && d.payments.find((p) => p.id === r.id);
  if (payment) return <span className={box}><EditButton req={{ kind: "payment", item: payment }} label="تعديل الدفعة" /><DeleteButton kind="payment" id={r.id} title="حذف الدفعة؟" text={`يُحذف تسجيل دفعة ${amount} من ${r.title}، ويعود المبلغ إلى المستحقات.`} /></span>;
  const expense = r.kind === "expense" && d.expenses.find((e) => e.id === r.id);
  if (expense) return <span className={box}><EditButton req={{ kind: "expense", item: expense }} label="تعديل المصروف" /><DeleteButton kind="expense" id={r.id} title="حذف المصروف؟" text={`يُحذف «${r.title}» بقيمة ${amount}.`} /></span>;
  const month = d.payslips.find((p) => p.id === r.id)?.month ?? monthOf(r.date);
  return (
    <span className={box}>
      <Link href={`/money/salaries${month === monthOf(d.today) ? "" : `?month=${month}`}`} className="icon-btn" aria-label="فتح في المرتبات" title="فتح في المرتبات">
        <ArrowUpRight className="size-4 -scale-x-100" />
      </Link>
    </span>
  );
}
