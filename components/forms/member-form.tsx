"use client";

import { useEffect, useState } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { createMember, updateMember, type Creds } from "@/app/team-actions";
import type { ActionState } from "@/app/actions";
import { JOB_TEMPLATES } from "@/lib/job-templates";
import type { Member } from "@/lib/types";
import { credsText } from "@/lib/work";
import { useApp } from "../app-context";
import { ActionForm, Alert, Field, Input, Submit, Textarea } from "../form";
import { confirm } from "../modal";
import { openForm } from "../form-host";
import { toast } from "../toast";

/** المسمى والوصف الوظيفي، مع نماذج جاهزة تملأ الخانتين */
function JobFields({ member }: { member?: Member }) {
  const fill = async (t: (typeof JOB_TEMPLATES)[number]) => {
    const box = document.querySelector("dialog.sheet[open] form");
    const title = box?.querySelector<HTMLInputElement>("[name=title]");
    const text = box?.querySelector<HTMLTextAreaElement>("[name=job_description]");
    if (!title || !text) return;
    const own = text.value.trim() && !JOB_TEMPLATES.some((x) => x.text === text.value);
    if (own && !(await confirm({ title: "استبدال الوصف الحالي؟", text: `سيحل وصف «${t.title}» محل ما كتبته.`, confirmLabel: "استبدال" }))) return;
    title.value = t.title;
    text.value = t.text;
    for (const el of [title, text]) el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  return (
    <>
      <div>
        <p className="mb-1.5 text-sm font-semibold">ابدأ من وصف جاهز</p>
        <div className="flex flex-wrap gap-2">
          {JOB_TEMPLATES.map((t) => (
            <button key={t.title} type="button" className="chip" onClick={() => void fill(t)}>
              {t.title}
            </button>
          ))}
        </div>
      </div>
      <Field name="title" label="المسمى الوظيفي">
        <Input name="title" defaultValue={member?.title ?? ""} placeholder="مثال: مصمم جرافيك" autoComplete="off" />
      </Field>
      <Field name="job_description" label="الوصف الوظيفي" hint="يظهر للموظف في صفحة «حسابي».">
        <Textarea name="job_description" rows={9} defaultValue={member?.job_description ?? ""} placeholder="المسؤوليات، ومعايير العمل، ومن يتابع معه" />
      </Field>
    </>
  );
}

export function MemberForm({ member, onDone }: { member?: Member; onDone: () => void }) {
  const { hub } = useApp();
  if (member)
    return (
      <ActionForm
        action={updateMember}
        schema="memberEdit"
        className="space-y-5"
        onSuccess={(s) => {
          toast(s.message ?? "تم الحفظ");
          onDone();
        }}
      >
        <input type="hidden" name="id" value={member.id} />
        <Field name="name" label="اسم الموظف" required>
          <Input name="name" defaultValue={member.name} autoComplete="off" />
        </Field>
        <JobFields member={member} />
        <div className="sheet-footer">
          <Submit className="btn btn-primary w-full">حفظ التعديلات</Submit>
        </div>
      </ActionForm>
    );
  return (
    <ActionForm
      action={createMember}
      schema="member"
      className="space-y-5"
      onSuccess={(s: ActionState & { creds?: Creds }) => {
        if (s.creds) openForm({ kind: "creds", creds: s.creds });
      }}
    >
      <p className="text-sm leading-7 text-ink-2">يرى الموظف المهام التي تسندها إليه ومواعيدها فقط، ويسلّم عمله منها. لا تظهر له الأسعار ولا المدفوعات ولا ملاحظاتك الخاصة.</p>
      <Field name="name" label="اسم الموظف" required>
        <Input name="name" autoFocus autoComplete="off" placeholder="مثال: أحمد علي" />
      </Field>
      <Field name="email" label="البريد الإلكتروني" required hint="يدخل به الموظف، وتصله عليه التنبيهات.">
        <Input name="email" type="email" inputMode="email" autoComplete="off" dir="ltr" className="field-input text-right" placeholder="name@example.com" />
      </Field>
      {hub && <JobFields />}
      <div className="sheet-footer">
        <Submit className="btn btn-primary w-full" pendingText="جارٍ إنشاء الحساب…">
          إنشاء الحساب
        </Submit>
      </div>
    </ActionForm>
  );
}

/** بيانات الدخول: تظهر مرة واحدة، ومعها أزرار إرسالها للموظف */
export function CredsPanel({ creds, onDone }: { creds: Creds; onDone: () => void }) {
  const [share, setShare] = useState(false);
  useEffect(() => setShare(typeof navigator.share === "function"), []);
  const text = () => credsText(creds, window.location.origin);
  const rows = [
    ["البريد", creds.email],
    ["كلمة المرور المؤقتة", creds.password],
  ];
  return (
    <div className="space-y-5">
      <Alert tone="ok">حساب {creds.name} جاهز. أرسل إليه بيانات الدخول الآن.</Alert>
      <dl className="divide-y divide-line rounded-2xl border border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="px-4 py-3">
            <dt className="text-[13px] text-ink-3">{k}</dt>
            <dd className="mt-0.5 text-right font-bold wrap-anywhere select-all" dir="ltr">
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-7 text-ink-2">لن تظهر كلمة المرور مرة أخرى. سيختار الموظف كلمة خاصة به عند أول دخول، ويمكنك إصدار كلمة جديدة في أي وقت من صفحة الفريق.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary col-span-2" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text())}`, "_blank", "noopener")}>
          <MessageCircle className="size-[18px]" aria-hidden /> إرسال على واتساب
        </button>
        <button
          type="button"
          className={`btn btn-secondary ${share ? "" : "col-span-2"}`}
          onClick={() =>
            navigator.clipboard.writeText(text()).then(
              () => toast("نُسخت بيانات الدخول"),
              () => toast("تعذّر النسخ. حدّد النص وانسخه يدويًا.", "bad"),
            )
          }
        >
          <Copy className="size-[18px]" aria-hidden /> نسخ
        </button>
        {share && (
          <button type="button" className="btn btn-secondary" onClick={() => void navigator.share({ text: text() }).catch(() => {})}>
            <Share2 className="size-[18px]" aria-hidden /> مشاركة
          </button>
        )}
      </div>
      <div className="sheet-footer">
        <button type="button" className="btn btn-ghost w-full" onClick={onDone}>
          تم
        </button>
      </div>
    </div>
  );
}
