import Link from "next/link";
import { MailCheck } from "lucide-react";
import { ActionForm, Submit } from "@/components/form";
import { resendVerification } from "../actions";

export const metadata = { title: "تأكيد البريد" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = await searchParams;
  return (
    <div className="text-center">
      <span className="mx-auto mb-6 grid size-20 place-items-center rounded-3xl bg-b-50 text-b-600">
        <MailCheck className="size-9" aria-hidden />
      </span>
      <h1 className="text-[28px] font-bold">تحقق من بريدك</h1>
      <p className="mt-2 leading-8 text-ink-2">
        أرسلنا رابط التفعيل إلى{" "}
        <bdi dir="ltr" className="font-semibold text-ink">
          {email || "بريدك الإلكتروني"}
        </bdi>
        . افتح الرسالة واضغط «تفعيل الحساب».
      </p>
      <ul className="mx-auto my-6 max-w-sm space-y-2 rounded-2xl bg-surface-2 p-4 text-start text-sm leading-7 text-ink-2">
        <li>• لم تصلك الرسالة؟ تحقق من «الرسائل غير المرغوب فيها» أو «العروض الترويجية».</li>
        <li>• الرابط صالح لمدة ٢٤ ساعة.</li>
      </ul>
      <ActionForm action={resendVerification} resetOnSuccess={false}>
        <input type="hidden" name="email" value={email} />
        <Submit className="btn btn-secondary w-full" pendingText="جارٍ الإرسال…">
          إعادة إرسال الرابط
        </Submit>
      </ActionForm>
      <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-b-700 hover:underline">
        العودة لتسجيل الدخول
      </Link>
    </div>
  );
}
