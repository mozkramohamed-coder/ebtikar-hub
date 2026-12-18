"use client";

import { useState } from "react";
import { savePayment } from "@/app/actions";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { METHOD_LABELS } from "@/lib/constants";
import { fmtNum } from "@/lib/format";
import { toast } from "../toast";
import type { Opt } from "./task-form";

export interface DueOpt {
  key: string;
  client_id: string;
  title: string;
  remaining: number;
}

export function PaymentForm({ clients, dues, today, defaultClient, defaultTarget, onDone }: { clients: Opt[]; dues: DueOpt[]; today: string; defaultClient?: string; defaultTarget?: string; onDone?: () => void }) {
  const [client, setClient] = useState(defaultClient ?? "");
  const [amount, setAmount] = useState("");
  const items = dues.filter((d) => d.client_id === client);
  const owed = items.reduce((s, d) => s + d.remaining, 0);
  return (
    <ActionForm
      action={savePayment}
      schema="payment"
      className="space-y-5"
      onSuccess={(s) => {
        toast(s.message ?? "تم الحفظ");
        onDone?.();
      }}
    >
      <Field name="client_id" label="العميل" required>
        <Select name="client_id" defaultValue={client} onChange={(e) => setClient(e.target.value)} autoFocus>
          <option value="">اختر العميل</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      {client && (
        <p className="-mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">
          {owed > 0 ? (
            <>
              المتبقي على العميل: <b className="num text-ink">{fmtNum(owed, 2)} ج.م</b>{" "}
              <button type="button" className="ms-1 font-semibold text-b-700 hover:underline" onClick={() => setAmount(String(owed))}>
                استخدم المبلغ
              </button>
            </>
          ) : (
            "لا توجد مبالغ مستحقة؛ الدفعة ستُسجَّل رصيدًا مقدّمًا."
          )}
        </p>
      )}
      <Field name="amount" label="المبلغ (ج.م)" required>
        <Input key={amount} name="amount" inputMode="decimal" defaultValue={amount} placeholder="٠" dir="ltr" className="field-input text-right text-lg font-bold" />
      </Field>
      <Field name="method" label="طريقة الدفع" required>
        <Select name="method" defaultValue="cash">
          {Object.entries(METHOD_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Field>
      {items.length > 0 && (
        <Field name="target" label="مقابل" hint="«دفعة عامة» تُخصم من الأقدم أولًا.">
          <Select name="target" defaultValue={defaultTarget ?? "general"}>
            <option value="general">دفعة عامة</option>
            {items.map((d) => (
              <option key={d.key} value={d.key}>
                {d.title} — متبقٍ {fmtNum(d.remaining, 2)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field name="paid_at" label="تاريخ الدفع" required>
        <Input name="paid_at" type="date" defaultValue={today} max={today} />
      </Field>
      <Field name="note" label="ملاحظة">
        <Textarea name="note" rows={2} placeholder="رقم التحويل أو أي تفاصيل" />
      </Field>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pt-4">
        <Submit className="btn btn-primary w-full">تسجيل الدفعة</Submit>
      </div>
    </ActionForm>
  );
}
