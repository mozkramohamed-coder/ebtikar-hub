"use client";

import { useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { importBackup } from "@/app/import-actions";
import { ActionForm, Field, Submit } from "./form";

/** رفع ملف النسخة الاحتياطية (xlsx) واستيراده. الملف لا يُحفظ؛ تُقرأ بياناته فقط. */
export function ImportForm() {
  const [name, setName] = useState("");
  return (
    <ActionForm action={importBackup} className="space-y-4" onSuccess={() => setName("")}>
      <Field name="file" label="ملف النسخة الاحتياطية" hint="بصيغة xlsx، بحد أقصى ٥ ميجابايت. لا يُكرَّر ما هو موجود بالفعل.">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-line-2 bg-page px-4 py-5 transition hover:border-[color:var(--color-b-400)] hover:bg-b-50">
          <FileSpreadsheet className="size-8 shrink-0 text-b-600" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{name || "اختر الملف أو اسحبه هنا"}</span>
            <span className="block text-sm text-ink-3">العملاء، المهام، الدفعات، الباقات، المصروفات، المواعيد</span>
          </span>
          <input
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => setName(e.target.files?.[0]?.name ?? "")}
          />
        </label>
      </Field>
      <Submit pendingText="جارٍ الاستيراد…">
        <Upload className="size-4" /> استيراد البيانات
      </Submit>
    </ActionForm>
  );
}
