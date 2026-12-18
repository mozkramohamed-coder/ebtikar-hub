"use client";

import { useState } from "react";
import { saveClient } from "@/app/actions";
import { ActionForm, Field, Input, Submit, Textarea } from "../form";
import { toast } from "../toast";
import type { Client } from "@/lib/types";

export function ClientForm({ client, onDone }: { client?: Client; onDone?: () => void }) {
  const [billing, setBilling] = useState(client?.billing_type ?? "piece");
  return (
    <ActionForm
      action={saveClient}
      schema="client"
      className="space-y-5"
      onSuccess={(s) => {
        toast(s.message ?? "تم الحفظ");
        onDone?.();
      }}
    >
      {client && <input type="hidden" name="id" value={client.id} />}
      <Field name="name" label="اسم العميل" required>
        <Input name="name" defaultValue={client?.name} placeholder="اسم الشخص أو الشركة" autoFocus />
      </Field>
      <Field name="phone" label="رقم الهاتف (واتساب)" hint="مصري أو دولي مع كود الدولة. الأرقام العربية مقبولة.">
        <Input name="phone" type="tel" inputMode="tel" defaultValue={client?.phone ?? ""} placeholder="01012345678" dir="ltr" className="field-input text-right" autoComplete="off" />
      </Field>
      <Field name="field" label="المجال">
        <Input name="field" defaultValue={client?.field ?? ""} placeholder="مثال: مطاعم، عقارات، ملابس" />
      </Field>
      <Field name="billing_type" label="نوع التعامل" required>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          {[
            ["piece", "بالقطعة", "سعر لكل مهمة"],
            ["monthly", "اشتراك شهري", "مبلغ ثابت كل شهر"],
          ].map(([v, l, h]) => (
            <label key={v} className={`cursor-pointer rounded-xl border p-3 transition ${billing === v ? "border-[color:var(--color-b-600)] bg-b-50" : "border-line-2 hover:border-[color:var(--color-b-300)]"}`}>
              <input type="radio" name="billing_type" value={v} checked={billing === v} onChange={() => setBilling(v as "piece" | "monthly")} className="sr-only" />
              <span className="block text-sm font-bold">{l}</span>
              <span className="block text-xs text-ink-3">{h}</span>
            </label>
          ))}
        </div>
      </Field>
      {billing === "monthly" && (
        <Field name="monthly_fee" label="قيمة الاشتراك الشهري (ج.م)" required>
          <Input name="monthly_fee" inputMode="decimal" defaultValue={client?.monthly_fee ? String(client.monthly_fee) : ""} dir="ltr" className="field-input text-right" />
        </Field>
      )}
      <Field name="notes" label="ملاحظات">
        <Textarea name="notes" defaultValue={client?.notes ?? ""} />
      </Field>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pt-4">
        <Submit className="btn btn-primary w-full">{client ? "حفظ التعديلات" : "إضافة العميل"}</Submit>
      </div>
    </ActionForm>
  );
}
