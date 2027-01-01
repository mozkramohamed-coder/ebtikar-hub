import type { ReactNode } from "react";
import { FileText } from "lucide-react";
import type { StrategySection } from "@/lib/strategy";
import { fmtSize, type DeliveryFile } from "@/lib/work";
import { RichText } from "./rich-text";

/** الاستراتيجية للقراءة: عند صاحب النشاط والموظف وفي صفحة العميل */
export function StrategyView({ sections, files, fileAction }: { sections: StrategySection[]; files: DeliveryFile[]; fileAction?: (f: DeliveryFile, i: number) => ReactNode }) {
  return (
    <div className="divide-y divide-line">
      {sections.map((s, i) => (
        <section key={i} className="break-inside-avoid px-4 py-4 md:px-5 md:py-5">
          <h3 className="mb-1 text-[17px] font-bold text-b-700">{s.title}</h3>
          <RichText text={s.body} className="text-ink-2" />
        </section>
      ))}
      {files.length > 0 && (
        <section className="no-print px-4 py-4 md:px-5 md:py-5">
          <h3 className="mb-2.5 text-[17px] font-bold text-b-700">الملفات</h3>
          <FileList files={files} action={fileAction} />
        </section>
      )}
    </div>
  );
}

export function FileList({ files, action }: { files: DeliveryFile[]; action?: (f: DeliveryFile, i: number) => ReactNode }) {
  return (
    <ul className="space-y-1.5">
      {files.map((f, i) => (
        <li key={f.path || i} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-page ps-3 pe-1.5">
          <FileText className="size-[18px] shrink-0 text-b-600" aria-hidden />
          <span className="min-w-0 flex-1 py-1.5">
            <span className="block truncate text-right text-sm font-semibold" dir="auto" title={f.name}>
              {f.name}
            </span>
            <span className="block text-xs text-ink-3">{fmtSize(f.size)}</span>
          </span>
          {action?.(f, i)}
        </li>
      ))}
    </ul>
  );
}
