"use client";

import { saveAppointment, saveExpense, savePackage } from "@/app/actions";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import { toast } from "../toast";
import type { Expense, Package } from "@/lib/types";
import type { Opt } from "./task-form";

const done = (onDone?: () => void) => (s: { message?: string }) => {
  toast(s.message ?? "تم الحفظ");
  onDone?.();
};

const Footer = ({ label }: { label: string }) => (
  <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pt-4">
    <Submit className="btn btn-primary w-full">{label}</Submit>
  </div>
);

export function PackageForm({ clients, pkg, defaultClient, onDone }: { clients: Opt[]; pkg?: Package; defaultClient?: string; onDone?: () => void }) {
  return (
    <ActionForm action={savePackage} schema="package" className="space-y-5" onSuccess={done(onDone)}>
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <Field name="name" label="اسم الباقة" required>
        <Input name="name" defaultValue={pkg?.name} placeholder="مثال: باقة السوشيال ميديا — يناير" autoFocus />
      </Field>
      <Field name="client_id" label="العميل" required>
        <Select name="client_id" defaultValue={pkg?.client_id ?? defaultClient ?? ""}>
          <option value="">اختر العميل</option>
          {clients.map((c) => (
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

export function ExpenseForm({ expense, today, onDone }: { expense?: Expense; today: string; onDone?: () => void }) {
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
        <Field name="spent_at" label="التاريخ" required>
          <Input name="spent_at" type="date" defaultValue={expense?.spent_at ?? today} />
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
      <label className="flex items-center gap-2.5 text-sm">
        <input type="checkbox" name="monthly" defaultChecked={expense?.monthly} className="size-4 accent-b-600" />
        مصروف شهري متكرر
      </label>
      <Footer label={expense ? "حفظ التعديلات" : "إضافة المصروف"} />
    </ActionForm>
  );
}

export function AppointmentForm({ clients, date, onDone }: { clients: Opt[]; date: string; onDone?: () => void }) {
  return (
    <ActionForm action={saveAppointment} schema="appointment" className="space-y-5" onSuccess={done(onDone)}>
      <Field name="title" label="عنوان الموعد" required>
        <Input name="title" placeholder="مثال: اجتماع مراجعة التصميمات" autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field name="date" label="التاريخ" required>
          <Input name="date" type="date" defaultValue={date} />
        </Field>
        <Field name="time" label="الوقت" required>
          <Input name="time" type="time" defaultValue="12:00" />
        </Field>
      </div>
      <Field name="client_id" label="العميل">
        <Select name="client_id" defaultValue="">
          <option value="">بدون عميل</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field name="notes" label="ملاحظات">
        <Textarea name="notes" rows={2} />
      </Field>
      <p className="text-[13px] text-ink-3">سيصلك تذكير قبل الموعد بساعة.</p>
      <Footer label="حفظ الموعد" />
    </ActionForm>
  );
}
