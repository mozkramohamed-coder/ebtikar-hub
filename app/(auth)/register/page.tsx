import Link from "next/link";
import { ActionForm, Field, Input, Submit } from "@/components/form";
import { PasswordInput } from "@/components/password";
import { register } from "../actions";

export const metadata = { title: "إنشاء حساب" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-[28px] font-bold">أنشئ حسابك</h1>
      <p className="mb-8 mt-1 text-ink-2">دقيقة واحدة وتبدأ تنظيم عملك.</p>
      <ActionForm action={register} schema="register" className="space-y-5">
        <Field name="name" label="الاسم" required>
          <Input name="name" autoComplete="name" placeholder="اسمك أو اسم نشاطك" autoFocus />
        </Field>
        <Field name="email" label="البريد الإلكتروني" required hint="سنرسل إليه رابط التفعيل.">
          <Input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" className="field-input text-right" placeholder="name@example.com" />
        </Field>
        <Field name="password" label="كلمة المرور" required hint="٨ أحرف على الأقل، فيها حرف ورقم.">
          <PasswordInput name="password" meter autoComplete="new-password" />
        </Field>
        <Field name="confirm" label="تأكيد كلمة المرور" required>
          <PasswordInput name="confirm" autoComplete="new-password" />
        </Field>
        <Field name="terms" label="">
          <label className="-mt-2 flex items-start gap-2.5 text-sm text-ink-2">
            <input type="checkbox" name="terms" className="mt-1 size-4 accent-b-600" />
            <span>
              أوافق على{" "}
              <Link href="/terms" target="_blank" className="link">
                شروط الاستخدام
              </Link>{" "}
              و
              <Link href="/privacy" target="_blank" className="link">
                سياسة الخصوصية
              </Link>
              .
            </span>
          </label>
        </Field>
        <Submit className="btn btn-primary h-12 w-full" pendingText="جارٍ إنشاء الحساب…">
          إنشاء الحساب
        </Submit>
      </ActionForm>
      <p className="mt-8 text-center text-sm text-ink-2">
        لديك حساب بالفعل؟{" "}
        <Link href="/login" className="font-semibold text-b-700 hover:underline">
          سجّل الدخول
        </Link>
      </p>
    </>
  );
}
