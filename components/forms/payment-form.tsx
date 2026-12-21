"use client";

import { useState } from "react";
import { deletePayment, savePayment } from "@/app/actions";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { METHOD_LABELS } from "@/lib/constants";
import { fmtNum } from "@/lib/format";
import { toast } from "../toast";
import { useApp } from "../app-context";
import type { FormDefaults } from "../form-host";
import type { Payment } from "@/lib/types";

export function PaymentForm({ payment, itemTitle, defaults, onDone }: { payment?: Payment; itemTitle?: string; defaults?: FormDefaults; onDone?: () => void }) {
  const { clients, dues, today } = useApp();
  const [client, setClient] = useState(payment?.client_id ?? defaults?.client ?? "");
  const [amount, setAmount] = useState({ v: payment ? String(payment.amount) : defaults?.amount ? String(defaults.amount) : "", n: 0 });
  const [target, setTarget] = useState((payment?.package_id ? `pkg:${payment.package_id}` : payment?.task_id) ?? defaults?.target ?? "general");
  const items = dues.filter((d) => d.client_id === client);
  const owed = items.reduce((s, d) => s + d.remaining, 0);
  const picked = items.find((d) => d.key === target);
  const suggest = picked?.remaining ?? owed;
  // البند المرتبط بالدفعة قد يكون مدفوعًا بالكامل فلا يظهر ضمن المستحقات
  const own = payment && client === payment.client_id && target !== "general" && !picked ? target : null;
  return (
    <ActionForm
      action={savePayment}
      schema="payment"
      className="space-y-5"
      onSuccess={(s) => {
        // الدفعة الجديدة يمكن التراجع عنها فورًا (مبلغ أو عميل خاطئ)
        const id = !payment && s.id;
        toast(
          s.message ?? "تم الحفظ",
          "ok",
          id
            ? {
                label: "تراجع",
                run: async () => {
                  const e = await deletePayment(id).catch(() => "تعذّر التراجع.");
                  toast(e ?? "أُلغي تسجيل الدفعة", e ? "bad" : "ok");
                },
              }
            : undefined,
        );
        onDone?.();
      }}
    >
      {payment && <input type="hidden" name="id" value={payment.id} />}
      <Field name="client_id" label="العميل" required>
        <Select
          name="client_id"
          defaultValue={client}
          onChange={(e) => {
            setClient(e.target.value);
            setTarget("general");
          }}
        >
          <option value="">اختر العميل</option>
          {clients.filter((c) => !c.hidden || c.id === client).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      {client && !payment && (
        <p className="-mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">
          {owed > 0 ? (
            <>
              {picked ? "المتبقي على هذا البند" : "المتبقي على العميل"}: <b className="num text-ink">{fmtNum(suggest, 2)} ج.م</b>{" "}
              <button type="button" className="link ms-1" onClick={() => setAmount((a) => ({ v: String(suggest), n: a.n + 1 }))}>
                استخدم المبلغ
              </button>
            </>
          ) : (
            "لا توجد مبالغ مستحقة؛ الدفعة ستُسجَّل رصيدًا مقدّمًا."
          )}
        </p>
      )}
      <Field name="amount" label="المبلغ (ج.م)" required>
        <Input key={amount.n} name="amount" inputMode="decimal" defaultValue={amount.v} autoFocus={!!client} placeholder="٠" dir="ltr" className="field-input text-right text-lg font-bold" />
      </Field>
      <Field name="method" label="طريقة الدفع" required>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="طريقة الدفع">
          {Object.entries(METHOD_LABELS).map(([k, v]) => (
            <label key={k} className="option">
              <input type="radio" name="method" value={k} defaultChecked={(payment?.method ?? "cash") === k} className="sr-only" />
              {v}
            </label>
          ))}
        </div>
      </Field>
      {(items.length > 0 || own) && (
        <Field name="target" label="مقابل" hint="«دفعة عامة» تُخصم من الأقدم أولًا.">
          <Select name="target" defaultValue={target} onChange={(e) => setTarget(e.target.value)}>
            {own && <option value={own}>{itemTitle ?? "البند الحالي"}</option>}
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
        <Input name="paid_at" type="date" defaultValue={payment?.paid_at ?? today} max={today} />
      </Field>
      <Field name="note" label="ملاحظة">
        <Textarea name="note" rows={2} defaultValue={payment?.note ?? ""} placeholder="رقم التحويل أو أي تفاصيل" />
      </Field>
      <div className="sheet-footer">
        <Submit className="btn btn-primary w-full">{payment ? "حفظ التعديلات" : "تسجيل الدفعة"}</Submit>
      </div>
    </ActionForm>
  );
}
