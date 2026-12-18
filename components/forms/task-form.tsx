"use client";

import { useState } from "react";
import { saveTask } from "@/app/actions";
import { ActionForm, Field, Input, Select, Submit, Textarea } from "../form";
import { STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { toast } from "../toast";
import type { Task } from "@/lib/types";

export interface Opt {
  id: string;
  name: string;
  client_id?: string;
}

export function TaskForm({
  clients,
  packages,
  types,
  task,
  defaultClient,
  onDone,
}: {
  clients: Opt[];
  packages: Opt[];
  types: string[];
  task?: Task;
  defaultClient?: string;
  onDone?: () => void;
}) {
  const [client, setClient] = useState(task?.client_id ?? defaultClient ?? "");
  const [pkg, setPkg] = useState(task?.package_id ?? "");
  const [customType, setCustomType] = useState(false);
  const pkgs = packages.filter((k) => k.client_id === client);
  return (
    <ActionForm
      action={saveTask}
      schema="task"
      className="space-y-5"
      onSuccess={(s) => {
        toast(s.message ?? "تم الحفظ");
        onDone?.();
      }}
    >
      {task && <input type="hidden" name="id" value={task.id} />}
      <Field name="title" label="عنوان المهمة" required>
        <Input name="title" defaultValue={task?.title} placeholder="مثال: تصميم ٤ منشورات لشهر يناير" autoFocus />
      </Field>
      <Field name="client_id" label="العميل" required>
        <Select name="client_id" defaultValue={client} onChange={(e) => (setClient(e.target.value), setPkg(""))}>
          <option value="">اختر العميل</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      {pkgs.length > 0 && (
        <Field name="package_id" label="ضمن باقة؟" hint="مهام الباقة سعرها داخل سعر الباقة.">
          <Select name="package_id" defaultValue={pkg} onChange={(e) => setPkg(e.target.value)}>
            <option value="">لا، مهمة مستقلة</option>
            {pkgs.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field name="type" label="النوع" required>
          {customType ? (
            <Input name="type" placeholder="اكتب النوع" autoFocus />
          ) : (
            <Select
              name="type"
              defaultValue={task?.type ?? "design"}
              onChange={(e) => {
                if (e.target.value === "__new") setCustomType(true);
              }}
            >
              {types.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
              <option value="__new">+ نوع جديد…</option>
            </Select>
          )}
        </Field>
        <Field name="status" label="الحالة">
          <Select name="status" defaultValue={task?.status ?? "todo"}>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field name="price" label="السعر (ج.م)" hint={pkg ? "ضمن الباقة" : undefined}>
          <Input name="price" inputMode="decimal" defaultValue={task?.price ? String(task.price) : ""} placeholder="٠" disabled={!!pkg} dir="ltr" className="field-input text-right" />
        </Field>
        <Field name="due_date" label="الموعد النهائي">
          <Input name="due_date" type="date" defaultValue={task?.due_date ?? ""} />
        </Field>
      </div>
      <Field name="hours" label="الساعات المتوقعة" hint="اختياري، يفيد في حساب قيمة ساعتك.">
        <Input name="hours" inputMode="decimal" defaultValue={task?.hours ? String(task.hours) : ""} placeholder="٠" dir="ltr" className="field-input text-right" />
      </Field>
      <Field name="notes" label="ملاحظات">
        <Textarea name="notes" defaultValue={task?.notes ?? ""} placeholder="تفاصيل، روابط، ملاحظات العميل…" />
      </Field>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-surface px-5 pt-4">
        <Submit className="btn btn-primary w-full">{task ? "حفظ التعديلات" : "إضافة المهمة"}</Submit>
      </div>
    </ActionForm>
  );
}
