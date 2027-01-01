import type { ReactNode } from "react";
import { DatabaseZap } from "lucide-react";
import { Empty } from "../ui";

/** سطر وصف القسم وأزراره، تحت تبويبات الحسابات */
export function PageBar({ text, actions }: { text: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 md:mb-5">
      <div className="min-w-0 text-[15px] text-ink-2 has-[[role=group]]:max-sm:w-full">{text}</div>
      {actions && <div className="no-print flex w-full flex-wrap items-center gap-2 *:flex-1 max-sm:[&_.btn]:px-3 sm:w-auto sm:*:flex-none">{actions}</div>}
    </div>
  );
}

/** قبل تشغيل ملف التحديث */
export const NeedsUpdate = ({ what }: { what: string }) => (
  <div className="card">
    <Empty icon={DatabaseZap} title={`خطوة واحدة لتفعيل ${what}`} text="شغّل ملف supabase/update.sql مرة واحدة من محرر SQL في Supabase، ثم حدّث هذه الصفحة." />
  </div>
);
