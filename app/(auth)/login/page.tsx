import Link from "next/link";
import { ActionForm, Alert, Field, Input, Submit } from "@/components/form";
import { PasswordInput } from "@/components/password";
import { login } from "../actions";

export const metadata = { title: "تسجيل الدخول" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; reset?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="text-[28px] font-bold">مرحبًا بعودتك</h1>
      <p className="mb-8 mt-1 text-ink-2">سجّل الدخول لمتابعة عملك.</p>
      {sp.error === "link" && <Alert tone="bad">الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.</Alert>}
      <ActionForm action={login} schema="login" className="space-y-5">
        <input type="hidden" name="next" value={sp.next ?? "/"} />
        <Field name="email" label="البريد الإلكتروني" required>
          <Input name="email" type="email" inputMode="email" autoComplete="email" dir="ltr" className="field-input text-right" placeholder="name@example.com" autoFocus />
        </Field>
        <Field name="password" label="كلمة المرور" required>
          <PasswordInput name="password" />
        </Field>
        <div className="-mt-2 text-start">
          <Link href="/forgot" className="text-sm font-semibold text-b-700 hover:underline">
            نسيت كلمة المرور؟
          </Link>
        </div>
        <Submit className="btn btn-primary h-12 w-full" pendingText="جارٍ التحقق…">
          تسجيل الدخول
        </Submit>
      </ActionForm>
      <p className="mt-8 text-center text-sm text-ink-2">
        ليس لديك حساب؟{" "}
        <Link href="/register" className="font-semibold text-b-700 hover:underline">
          أنشئ حسابًا
        </Link>
      </p>
    </>
  );
}
