"use client";

import { useState } from "react";
import { saveClient } from "@/app/actions";
import { useApp } from "../app-context";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { LogoPicker } from "../logo-picker";
import { toast } from "../toast";
import { fmtNum } from "@/lib/format";
import type { Client } from "@/lib/types";

export function ClientForm({ client, onDone }: { client?: Client; onDone?: () => void }) {
  const { hub } = useApp();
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
      {hub && <LogoPicker path={client?.logo_path} />}
      {hub && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">نوع العميل</legend>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["company", "شركة"],
              ["person", "شخص"],
            ].map(([v, l]) => (
              <label key={v} className="option">
                <input type="radio" name="kind" value={v} defaultChecked={client ? client.kind === v : v === "company"} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
      )}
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
            <label key={v} className="option !block !h-auto !p-3 !text-start">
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
      {hub && (
        <>
          <Field name="pay_day" label="يوم الدفع من كل شهر" hint="يصلك تذكير في هذا اليوم إن كان عليه مبلغ.">
            <Select name="pay_day" defaultValue={client?.pay_day ? String(client.pay_day) : ""}>
              <option value="">غير محدد</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={i + 1}>
                  يوم {fmtNum(i + 1)}
                </option>
              ))}
            </Select>
          </Field>
          <Field name="contact_name" label="اسم المسؤول">
            <Input name="contact_name" defaultValue={client?.contact_name ?? ""} placeholder="من تتواصل معه" autoComplete="off" />
          </Field>
          <Field name="email" label="البريد الإلكتروني">
            <Input name="email" type="email" inputMode="email" defaultValue={client?.email ?? ""} dir="ltr" className="field-input text-right" placeholder="name@example.com" autoComplete="off" />
          </Field>
          <Field name="website" label="الموقع أو صفحة التواصل">
            <Input name="website" inputMode="url" defaultValue={client?.website ?? ""} dir="ltr" className="field-input text-right" placeholder="example.com" autoComplete="off" />
          </Field>
          <Field name="address" label="العنوان">
            <Input name="address" defaultValue={client?.address ?? ""} autoComplete="off" />
          </Field>
          <Field name="about" label="نبذة عن النشاط">
            <Textarea name="about" defaultValue={client?.about ?? ""} placeholder="ماذا يقدّم العميل، وما يميّزه" />
          </Field>
        </>
      )}
      <Field name="notes" label="ملاحظات" hint={hub ? "خاصة بك. لا تظهر للعميل ولا للموظفين." : undefined}>
        <Textarea name="notes" defaultValue={client?.notes ?? ""} />
      </Field>
      <div className="sheet-footer">
        <Submit className="btn btn-primary w-full">{client ? "حفظ التعديلات" : "إضافة العميل"}</Submit>
      </div>
    </ActionForm>
  );
}
