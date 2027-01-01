import type { ReactNode } from "react";
import { diffDays, fmtDate, money, toCairoDate } from "@/lib/format";
import { count } from "@/lib/plural";
import { REQUEST_STATUS, REQUEST_TYPES, type MemberRequest } from "@/lib/requests";
import { RichText } from "./rich-text";
import { Badge } from "./ui";

/** طلب موظف: عند الموظف نفسه وعند مديره */
export function RequestCard({ r, who, children }: { r: MemberRequest; who?: string; children?: ReactNode }) {
  const [label, tone] = REQUEST_STATUS[r.status];
  const days = r.type === "leave" && r.date_from ? diffDays(r.date_to ?? r.date_from, r.date_from) + 1 : 0;
  const facts = [
    r.date_from && (r.type === "deadline" ? `الموعد المقترح: ${fmtDate(r.date_from)}` : `${fmtDate(r.date_from)}${r.date_to && r.date_to !== r.date_from ? ` – ${fmtDate(r.date_to)}` : ""} (${count(days, "day")})`),
    r.amount && money(Number(r.amount)),
  ].filter(Boolean);
  return (
    <article className="card p-4 sm:p-5" data-request={r.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-bold break-words">{who ? `${who}: ${REQUEST_TYPES[r.type]}` : REQUEST_TYPES[r.type]}</h3>
          <p className="text-[13px] text-ink-3">أُرسل {fmtDate(toCairoDate(r.created_at))}</p>
        </div>
        <Badge className={tone}>{label}</Badge>
      </div>
      {facts.length > 0 && <p className="num mt-2 font-semibold text-b-700">{facts.join(" · ")}</p>}
      <RichText text={r.details} className="mt-1.5 text-[15px] text-ink-2" />
      {r.reply && (
        <div className="mt-3 rounded-xl bg-page px-3.5 py-2.5">
          <p className="text-xs font-semibold text-ink-3">الرد</p>
          <RichText text={r.reply} className="text-[15px]" />
        </div>
      )}
      {children && <div className="mt-3">{children}</div>}
    </article>
  );
}
