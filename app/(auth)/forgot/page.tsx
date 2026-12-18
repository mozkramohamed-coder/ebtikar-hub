import Link from "next/link";
import { ActionForm, Field, Input, Submit } from "@/components/form";
import { forgotPassword } from "../actions";

export const metadata = { title: "نسيت كلمة المرور" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-[28px] font-bold">نسيت كلمة المرور؟</h1>
      <p className="mb-8 mt-1 leading-7 text-ink-2">اكتب بريدك وسنرسل لك رابطًا لتعيين كلمة مرور جديدة.</p>
      <ActionForm action={forgotPassword} schema="forgot" className="space-y-5">
        <Field name="email" label="البريد الإلكتروني" required>
          <Input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" className="field-input text-right" placeholder="name@example.com" autoFocus />
        </Field>
        <Submit className="btn btn-primary h-12 w-full" pendingText="جارٍ الإرسال…">
          إرسال الرابط
        </Submit>
      </ActionForm>
      <Link href="/login" className="mt-8 block text-center text-sm font-semibold text-b-700 hover:underline">
        العودة لتسجيل الدخول
      </Link>
    </>
  );
}
