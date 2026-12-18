import Link from "next/link";
import { ArrowLeft, BellRing, FileSpreadsheet, Sparkles } from "lucide-react";
import { getData } from "@/lib/data";
import { notifyLater } from "@/lib/notify";
import { saveProfile } from "@/app/actions";
import { ActionForm, Field, Input, Submit } from "@/components/form";
import { ImportForm } from "@/components/import-form";
import { AddButton } from "@/components/add-buttons";
import { Mark } from "@/components/ui";

export const metadata = { title: "أهلًا بك" };

export default async function Onboarding() {
  const d = await getData();
  // رسالة ترحيب مرة واحدة فقط (مفتاح منع التكرار)
  notifyLater({
    userId: d.user.id,
    kind: "welcome",
    title: "أهلًا بك في ابتكار",
    body: "حسابك جاهز. ابدأ بإضافة عملائك أو استيراد نسختك الاحتياطية.",
    url: "/",
    dedupeKey: "welcome",
    email: {
      subject: "أهلًا بك في ابتكار — حسابك جاهز",
      intro: "تم تفعيل حسابك بنجاح. من هنا تدير عملاءك ومهامك ودفعاتك في مكان واحد.",
      items: ["أضف عملاءك أو استورد نسختك الاحتياطية من الإعدادات", "ثبّت التطبيق على جوالك وفعّل الإشعارات", "اسأل المساعد الذكي عن أي شيء في عملك"],
      cta: "ابدأ الآن",
    },
  });
  const hasData = d.clients.length > 0;

  return (
    <div className="mx-auto max-w-2xl py-2">
      <div className="mb-8 flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-navy">
          <Mark white className="size-9" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">أهلًا {d.displayName}، حسابك جاهز</h1>
          <p className="text-ink-3">ثلاث خطوات سريعة وتبدأ. يمكنك تخطي أي خطوة والعودة لها من الإعدادات.</p>
        </div>
      </div>

      <ol className="space-y-5">
        <li className="card p-5 sm:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
            <span className="grid size-7 place-items-center rounded-full bg-b-600 text-sm text-white">١</span> عرّفنا بنفسك
          </h2>
          <p className="mb-4 text-sm text-ink-3">الهدف الشهري يساعدك على متابعة دخلك من الرئيسية.</p>
          <ActionForm action={saveProfile} schema="profile" resetOnSuccess={false} className="grid gap-4 sm:grid-cols-3">
            <Field name="display_name" label="الاسم" required>
              <Input name="display_name" defaultValue={d.profile?.display_name ?? d.displayName} />
            </Field>
            <Field name="business_name" label="اسم النشاط">
              <Input name="business_name" defaultValue={d.profile?.business_name ?? ""} />
            </Field>
            <Field name="monthly_goal" label="الهدف الشهري (ج.م)">
              <Input name="monthly_goal" inputMode="decimal" defaultValue={d.profile?.monthly_goal ? String(d.profile.monthly_goal) : ""} />
            </Field>
            <div className="sm:col-span-3">
              <Submit>حفظ</Submit>
            </div>
          </ActionForm>
        </li>

        <li className="card p-5 sm:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
            <span className="grid size-7 place-items-center rounded-full bg-b-600 text-sm text-white">٢</span> بياناتك
          </h2>
          {hasData ? (
            <p className="text-sm text-ok-ink">لديك {d.clients.length} عميل بالفعل. ممتاز!</p>
          ) : (
            <>
              <p className="mb-4 flex items-center gap-2 text-sm text-ink-3">
                <FileSpreadsheet className="size-4" /> عندك نسخة احتياطية من النسخة القديمة؟ ارفعها هنا، أو أضف أول عميل.
              </p>
              <ImportForm />
              <div className="mt-4 flex items-center gap-3 text-sm text-ink-3">
                <span className="h-px flex-1 bg-line" /> أو <span className="h-px flex-1 bg-line" />
              </div>
              <div className="mt-4">
                <AddButton kind="client" label="أضف أول عميل" variant="btn-secondary" />
              </div>
            </>
          )}
        </li>

        <li className="card p-5 sm:p-6">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold">
            <span className="grid size-7 place-items-center rounded-full bg-b-600 text-sm text-white">٣</span> لا تفوتك التذكيرات
          </h2>
          <p className="mb-4 text-sm text-ink-3">ثبّت التطبيق على جوالك وفعّل الإشعارات لتصلك تذكيرات المواعيد والمهام حتى والتطبيق مغلق.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/settings#notifications" className="btn btn-secondary">
              <BellRing className="size-4" /> إعداد الإشعارات
            </Link>
            <Link href="/assistant" className="btn btn-secondary">
              <Sparkles className="size-4" /> جرّب المساعد الذكي
            </Link>
          </div>
        </li>
      </ol>

      <div className="mt-8 flex justify-end">
        <Link href="/" className="btn btn-primary h-12 px-6">
          الانتقال للرئيسية <ArrowLeft className="size-4" />
        </Link>
      </div>
    </div>
  );
}
