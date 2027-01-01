"use client";

import { useState } from "react";
import { cancelRequest, sendRequest } from "@/app/(employee)/my/actions";
import { REQUEST_TYPES, type RequestType } from "@/lib/requests";
import { ActionForm, Field, Input, Submit, Textarea } from "../form";
import { confirm } from "../modal";
import { toast } from "../toast";

const HINTS: Record<RequestType, string> = {
  leave: "سبب الإجازة، ومن يتابع مهامك خلالها",
  advance: "سبب السلفة، وكيف تفضّل سدادها",
  tools: "اسم الأداة أو الاشتراك، ولماذا تحتاجه",
  deadline: "اسم المهمة، ولماذا تحتاج وقتًا أطول",
  other: "اكتب طلبك بالتفصيل",
};

export function RequestForm() {
  const [type, setType] = useState<RequestType>("leave");
  const [n, setN] = useState(0);
  return (
    <ActionForm
      key={n}
      action={sendRequest}
      schema="request"
      className="space-y-4"
      onSuccess={(s) => {
        toast(s.message ?? "أُرسل الطلب");
        setType("leave");
        setN((x) => x + 1);
      }}
    >
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">نوع الطلب</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(Object.keys(REQUEST_TYPES) as RequestType[]).map((t) => (
            <label key={t} className={`option ${t === "other" ? "max-sm:col-span-2" : ""}`}>
              <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
              {REQUEST_TYPES[t]}
            </label>
          ))}
        </div>
      </fieldset>
      {type === "leave" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="date_from" label="أول يوم" required>
            <Input name="date_from" type="date" />
          </Field>
          <Field name="date_to" label="آخر يوم" hint="اتركه فارغًا ليوم واحد.">
            <Input name="date_to" type="date" />
          </Field>
        </div>
      )}
      {type === "deadline" && (
        <Field name="date_from" label="الموعد الجديد المقترح">
          <Input name="date_from" type="date" />
        </Field>
      )}
      {(type === "advance" || type === "tools") && (
        <Field name="amount" label={type === "advance" ? "المبلغ المطلوب" : "التكلفة إن كنت تعرفها"} required={type === "advance"}>
          <Input name="amount" inputMode="decimal" placeholder="٠" autoComplete="off" />
        </Field>
      )}
      <Field name="details" label="التفاصيل" required>
        <Textarea name="details" rows={4} maxLength={2000} placeholder={HINTS[type]} />
      </Field>
      <Submit className="btn btn-primary w-full" pendingText="جارٍ الإرسال…">
        إرسال الطلب
      </Submit>
    </ActionForm>
  );
}

export function CancelRequest({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      disabled={busy}
      onClick={async () => {
        if (!(await confirm({ title: "إلغاء الطلب؟", text: "لن يراه مديرك بين الطلبات المنتظرة.", confirmLabel: "إلغاء الطلب", cancelLabel: "رجوع" }))) return;
        setBusy(true);
        const e = await cancelRequest(id).catch(() => "تعذّر الاتصال. لم يُلغَ الطلب.");
        setBusy(false);
        toast(e ?? "أُلغي الطلب", e ? "bad" : "ok");
      }}
    >
      إلغاء الطلب
    </button>
  );
}
