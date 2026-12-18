import Link from "next/link";
import { ActionForm, Alert, Field, Submit } from "@/components/form";
import { PasswordInput } from "@/components/password";
import { supabaseServer } from "@/lib/supabase/server";
import { resetPassword } from "../actions";

export const metadata = { title: "كلمة مرور جديدة" };

export default async function ResetPage() {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  return (
    <>
      <h1 className="text-[28px] font-bold">كلمة مرور جديدة</h1>
      <p className="mb-8 mt-1 text-ink-2">اختر كلمة مرور قوية لم تستخدمها من قبل.</p>
      {!user ? (
        <>
          <Alert tone="bad">انتهت صلاحية الرابط أو استُخدم من قبل.</Alert>
          <Link href="/forgot" className="btn btn-primary w-full">
            اطلب رابطًا جديدًا
          </Link>
        </>
      ) : (
        <ActionForm action={resetPassword} schema="reset" className="space-y-5">
          <Field name="password" label="كلمة المرور الجديدة" required hint="٨ أحرف على الأقل، فيها حرف ورقم.">
            <PasswordInput name="password" meter autoComplete="new-password" />
          </Field>
          <Field name="confirm" label="تأكيد كلمة المرور" required>
            <PasswordInput name="confirm" autoComplete="new-password" />
          </Field>
          <Submit className="btn btn-primary h-12 w-full">حفظ كلمة المرور</Submit>
        </ActionForm>
      )}
    </>
  );
}
