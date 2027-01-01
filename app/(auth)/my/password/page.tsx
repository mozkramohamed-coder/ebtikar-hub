import { firstPassword } from "../../actions";
import { ActionForm, Field, Submit } from "@/components/form";
import { PasswordInput } from "@/components/password";

export const metadata = { title: "اختر كلمة مرورك" };

export default function FirstPasswordPage() {
  return (
    <>
      <h1 className="text-[28px] font-bold">اختر كلمة مرورك</h1>
      <p className="mb-8 mt-1 text-ink-2">دخلت بكلمة مرور مؤقتة. اختر كلمة خاصة بك لا يعرفها غيرك، ثم تظهر لك مهامك.</p>
      <ActionForm action={firstPassword} schema="reset" className="space-y-5">
        <Field name="password" label="كلمة المرور الجديدة" required hint="٨ أحرف على الأقل، فيها حرف ورقم.">
          <PasswordInput name="password" meter autoComplete="new-password" />
        </Field>
        <Field name="confirm" label="تأكيد كلمة المرور" required>
          <PasswordInput name="confirm" autoComplete="new-password" />
        </Field>
        <Submit className="btn btn-primary h-12 w-full">حفظ والمتابعة</Submit>
      </ActionForm>
      <form action="/auth/signout" method="post" className="mt-4 text-center">
        <button className="link text-sm">تسجيل الخروج</button>
      </form>
    </>
  );
}
