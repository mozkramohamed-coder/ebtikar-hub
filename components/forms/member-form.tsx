"use client";

import { useEffect, useState } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { createMember, type Creds } from "@/app/team-actions";
import type { ActionState } from "@/app/actions";
import { credsText } from "@/lib/work";
import { ActionForm, Alert, Field, Input, Submit } from "../form";
import { openForm } from "../form-host";
import { toast } from "../toast";

export function MemberForm() {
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
