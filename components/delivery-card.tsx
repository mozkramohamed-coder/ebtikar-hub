import type { ReactNode } from "react";
import { FileText, Link2, MessageSquareWarning } from "lucide-react";
import { fmtDate, fmtTime, toCairoDate } from "@/lib/format";
import { fmtSize, type Delivery, type DeliveryFile } from "@/lib/work";
import { RichText } from "./rich-text";

/** تسليم واحد: الملفات والرابط والملاحظة، ثم ملاحظات المراجعة إن وُجدت */
export function DeliveryCard({ d, title, fileAction, children }: { d: Delivery; title: string; fileAction?: (f: DeliveryFile) => ReactNode; children?: ReactNode }) {
  return (
    <article className="rounded-2xl border border-line p-3.5" data-delivery={d.id}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="font-bold">{title}</h4>
        <time dateTime={d.created_at} className="text-xs text-ink-3">
          {fmtDate(toCairoDate(d.created_at))}، {fmtTime(d.created_at)}
        </time>
      </header>
      {d.note && <RichText text={d.note} className="mt-1.5 text-sm text-ink-2" />}
      {(d.files.length > 0 || d.url) && (
        <ul className="mt-2.5 space-y-1.5">
          {d.files.map((f) => (
            <li key={f.path} className="flex min-h-11 items-center gap-2.5 rounded-xl bg-page ps-3 pe-1.5">
              <FileText className="size-[18px] shrink-0 text-b-600" aria-hidden />
              <span className="min-w-0 flex-1 py-1.5">
                <span className="block truncate text-right text-sm font-semibold" dir="auto" title={f.name}>
                  {f.name}
                </span>
                <span className="block text-xs text-ink-3">{fmtSize(f.size)}</span>
              </span>
              {fileAction?.(f)}
            </li>
          ))}
          {d.url && (
            <li>
              <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2.5 rounded-xl bg-page px-3 text-sm font-semibold text-b-700 transition hover:bg-b-50">
                <Link2 className="size-[18px] shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-end" dir="ltr">
                  {d.url.replace(/^https?:\/\//, "")}
                </span>
              </a>
            </li>
          )}
        </ul>
      )}
      {d.feedback && (
        <div className="mt-2.5 rounded-xl bg-warn-bg p-3 text-sm text-warn-ink">
          <p className="flex items-center gap-1.5 font-bold">
            <MessageSquareWarning className="size-4" aria-hidden /> المطلوب تعديله
          </p>
          <RichText text={d.feedback} className="mt-1" />
        </div>
      )}
      {children}
    </article>
  );
}
