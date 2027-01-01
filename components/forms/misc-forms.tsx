"use client";

import { useState } from "react";
import { saveAppointment, saveExpense, savePackage } from "@/app/actions";
import { CheckCard } from "../check-card";
import { MethodField } from "../method-field";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { toast } from "../toast";
import { toCairoDate, toCairoTime } from "@/lib/format";
import type { Appointment, Expense, Package } from "@/lib/types";
import { useApp } from "../app-context";
import type { FormDefaults } from "../form-host";

const done = (onDone?: () => void) => (s: { message?: string }) => {
  toast(s.message ?? "تم الحفظ");
  onDone?.();
};

const Footer = ({ label }: { label: string }) => (
  <div className="sheet-footer">
    <Submit className="btn btn-primary w-full">{label}</Submit>
  </div>
);

export function PackageForm({ pkg, defaultClient, onDone }: { pkg?: Package; defaultClient?: string; onDone?: () => void }) {
  const { clients } = useApp();
  return (
    <ActionForm action={savePackage} schema="package" className="space-y-5" onSuccess={done(onDone)}>
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <Field name="name" label="اسم الباقة" required>
        <Input name="name" defaultValue={pkg?.name} placeholder="مثال: باقة السوشيال ميديا — يناير" autoFocus />
      </Field>
      <Field name="client_id" label="العميل" required>
        <Select name="client_id" defaultValue={pkg?.client_id ?? defaultClient ?? ""}>
          <option value="">اختر العميل</option>
          {clients.filter((c) => !c.hidden || c.id === pkg?.client_id).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field name="price" label="سعر الباقة (ج.م)" required hint="المهام داخل الباقة لا تُحسب منفصلة.">
        <Input name="price" inputMode="decimal" defaultValue={pkg ? String(pkg.price) : ""} dir="ltr" className="field-input text-right" />
      </Field>
      <Footer label={pkg ? "حفظ التعديلات" : "إضافة الباقة"} />
    </ActionForm>
  );
}

export function ExpenseForm({ expense, pay, onDone }: { expense?: Expense; pay?: boolean; onDone?: () => void }) {
  const { today, acc } = useApp();
  const [unpaid, setUnpaid] = useState(expense?.paid === false && !pay);
  return (
    <ActionForm action={saveExpense} schema="expense" className="space-y-5" onSuccess={done(onDone)}>
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <Field name="title" label="بند المصروف" required>
        <Input name="title" defaultValue={expense?.title} placeholder="مثال: اشتراك أدوبي" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field name="amount" label="المبلغ (ج.م)" required>
          <Input name="amount" inputMode="decimal" defaultValue={expense ? String(expense.amount) : ""} dir="ltr" className="field-input text-right" />
        </Field>
        <Field name="spent_at" label={unpaid ? "موعد الدفع" : "التاريخ"} required>
          <Input name="spent_at" type="date" defaultValue={pay ? today : (expense?.spent_at ?? today)} />
        </Field>
      </div>
      <Field name="category" label="التصنيف">
        <Input name="category" list="expense-cats" defaultValue={expense?.category ?? ""} placeholder="اختر أو اكتب تصنيفًا" />
        <datalist id="expense-cats">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      {acc && (unpaid ? <input type="hidden" name="method" value={expense?.method ?? "cash"} /> : <MethodField value={expense?.method} />)}
      <div className="space-y-2">
        <CheckCard name="monthly" checked={expense?.monthly} title="مصروف شهري ثابت" text="نذكّرك به أول كل شهر لتسجيله بضغطة واحدة." />
        {acc && !pay && <CheckCard name="unpaid" checked={unpaid} onChange={setUnpaid} title="لم أدفعه بعد" text="يبقى ضمن ما عليك، ولا يُحسب مصروفًا حتى تدفعه. نذكّرك في موعده." />}
      </div>
      <Footer label={pay ? "تسجيل الدفع" : expense ? "حفظ التعديلات" : unpaid ? "إضافة الفاتورة" : "إضافة المصروف"} />
    </ActionForm>
  );
}

export function AppointmentForm({ appt, defaults, onDone }: { appt?: Appointment; defaults?: FormDefaults; onDone?: () => void }) {
  const { clients, today } = useApp();
  return (
    <ActionForm action={saveAppointment} schema="appointment" className="space-y-5" onSuccess={done(onDone)}>
      {appt && <input type="hidden" name="id" value={appt.id} />}
      <Field name="title" label="عنوان الموعد" required>
        <Input name="title" defaultValue={appt?.title} placeholder="مثال: اجتماع مراجعة التصميمات" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field name="date" label="التاريخ" required>
          <Input name="date" type="date" defaultValue={appt ? toCairoDate(appt.starts_at) : (defaults?.date ?? today)} />
        </Field>
        <Field name="time" label="الوقت" required>
          <Input name="time" type="time" defaultValue={appt ? toCairoTime(appt.starts_at) : "12:00"} />
        </Field>
      </div>
      <Field name="client_id" label="العميل">
        <Select name="client_id" defaultValue={appt?.client_id ?? defaults?.client ?? ""}>
          <option value="">بدون عميل</option>
          {clients.filter((c) => !c.hidden || c.id === appt?.client_id).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field name="notes" label="ملاحظات">
        <Textarea name="notes" rows={2} defaultValue={appt?.notes ?? ""} placeholder="المكان أو رابط الاجتماع" />
      </Field>
      <p className="text-[13px] text-ink-3">سيصلك تذكير قبل الموعد بساعة.</p>
      <Footer label={appt ? "حفظ التعديلات" : "إضافة الموعد"} />
    </ActionForm>
  );
}
