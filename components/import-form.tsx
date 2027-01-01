"use client";

import { useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { importBackup } from "@/app/import-actions";
import { ActionForm, Alert, Field, Submit } from "./form";

/** رفع ملف النسخة الاحتياطية (xlsx) واستيراده. الملف لا يُحفظ؛ تُقرأ بياناته فقط. */
export function ImportForm() {
  const [name, setName] = useState("");
  const [done, setDone] = useState("");
  return (
    <ActionForm
      action={importBackup}
      className="space-y-4"
      resetOnSuccess
      onSuccess={(s) => {
        setName("");
        setDone(s.message ?? "");
      }}
    >
      {done && !name && <Alert tone="ok">{done}</Alert>}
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
      <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-page p-3.5">
        <input type="checkbox" name="update" value="1" className="mt-1 size-5 shrink-0 accent-[var(--color-b-600)]" />
        <span>
          <span className="block font-semibold">حدّث المهام الموجودة من الملف</span>
          <span className="block text-sm text-ink-3">حالة المهمة وسعرها في الملف يحلّان محل المسجّل هنا. فعّله إن كان الملف هو الأحدث.</span>
        </span>
      </label>
      <Submit pendingText="جارٍ الاستيراد…">
        <Upload className="size-4" /> استيراد البيانات
      </Submit>
    </ActionForm>
  );
}
