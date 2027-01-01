"use client";

import { BriefcaseBusiness } from "lucide-react";
import type { Member } from "@/lib/types";
import { openForm } from "./form-host";

/** المسمى الوظيفي على بطاقة الموظف؛ يفتح الوصف الوظيفي للتعديل */
export function JobButton({ m }: { m: Member }) {
  return (
    <button type="button" onClick={() => openForm({ kind: "member", item: m })} className={`flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-start text-sm transition ${m.job_description ? "bg-page hover:bg-surface-2" : "border border-dashed border-line-2 text-b-700 hover:bg-b-50"}`}>
      <BriefcaseBusiness className="size-4 shrink-0 text-b-600" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-semibold">{m.job_description ? "الوصف الوظيفي" : "أضف الوصف الوظيفي"}</span>
    </button>
  );
}
