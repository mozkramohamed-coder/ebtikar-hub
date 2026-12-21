import { Bell, Download, LogOut, Shield, Upload, User } from "lucide-react";
import type { ReactNode } from "react";
import { getData, requireUser } from "@/lib/data";
import { saveProfile } from "@/app/actions";
import { changePassword } from "@/app/(auth)/actions";
import { ActionForm, Field, Input, Submit } from "@/components/form";
import { PasswordInput } from "@/components/password";
import { MfaSetup } from "@/components/mfa-setup";
import { NotificationSettings } from "@/components/notification-settings";
import { ImportForm } from "@/components/import-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "الإعدادات" };

function Block({ id, icon: Icon, title, text, children }: { id: string; icon: typeof User; title: string; text: string; children: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-24 p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-b-50 text-b-700">
          <Icon className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-ink-3">{text}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const LINKS = [
  ["profile", "الملف الشخصي"],
  ["notifications", "الإشعارات"],
  ["security", "الأمان"],
  ["import", "الاستيراد والتصدير"],
] as const;

export default async function SettingsPage() {
  const [d, { sb, user }] = await Promise.all([getData(), requireUser()]);
  const { data: prefs } = await sb.from("profiles").select("notify_email, notify_push, daily_digest_hour").eq("id", user.id).maybeSingle();
  const p = d.profile;

  return (
    <>
      <PageHeader title="الإعدادات" subtitle={d.user.email} />
      <nav aria-label="أقسام الإعدادات" className="scroll-row mb-5">
        {LINKS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="chip">
            {label}
          </a>
        ))}
      </nav>
      <div className="stagger grid gap-4 md:gap-5 lg:max-w-3xl">
        <Block id="profile" icon={User} title="الملف الشخصي" text="يظهر اسمك في التحية والتقارير والرسائل.">
          <ActionForm action={saveProfile} schema="profile" resetOnSuccess={false} successToast className="grid gap-4 sm:grid-cols-2">
            <Field name="display_name" label="الاسم" required>
              <Input name="display_name" defaultValue={p?.display_name ?? ""} autoComplete="name" />
            </Field>
            <Field name="business_name" label="اسم النشاط">
              <Input name="business_name" defaultValue={p?.business_name ?? ""} placeholder="مثال: استوديو محمد" />
            </Field>
            <Field name="monthly_goal" label="الهدف الشهري (ج.م)" hint="دخلك المستهدف كل شهر، ويظهر تقدّمك نحوه في الرئيسية." className="sm:col-span-2">
              <Input name="monthly_goal" inputMode="decimal" defaultValue={p?.monthly_goal ? String(p.monthly_goal) : ""} placeholder="٠" />
            </Field>
            <div className="flex items-end sm:col-span-2">
              <Submit>حفظ التغييرات</Submit>
            </div>
          </ActionForm>
        </Block>

        <Block id="notifications" icon={Bell} title="الإشعارات" text="تذكيرات بالمهام المتأخرة والمواعيد والمستحقات، على هذا الجهاز وبالبريد.">
          <NotificationSettings
            initial={{
              notify_email: prefs?.notify_email ?? true,
              notify_push: prefs?.notify_push ?? true,
              daily_digest_hour: prefs?.daily_digest_hour ?? 9,
            }}
          />
        </Block>

        <Block id="security" icon={Shield} title="الأمان" text="كلمة المرور والتحقق بخطوتين. نرسل لك بريدًا عند أي تغيير.">
          <h3 className="mb-3 font-bold">تغيير كلمة المرور</h3>
          <ActionForm action={changePassword} schema="changePassword" successToast className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field name="current" label="كلمة المرور الحالية" required>
                <PasswordInput name="current" autoComplete="current-password" />
              </Field>
            </div>
            <Field name="password" label="كلمة المرور الجديدة" required hint="٨ أحرف على الأقل، فيها حرف ورقم.">
              <PasswordInput name="password" meter autoComplete="new-password" />
            </Field>
            <Field name="confirm" label="تأكيد كلمة المرور" required>
              <PasswordInput name="confirm" autoComplete="new-password" />
            </Field>
            <div className="sm:col-span-2">
              <Submit pendingText="جارٍ التغيير…">تغيير كلمة المرور</Submit>
            </div>
          </ActionForm>
          <hr className="my-6 border-line" />
          <MfaSetup />
        </Block>

        <Block id="import" icon={Upload} title="الاستيراد والتصدير" text="انقل بياناتك من النسخة القديمة، أو نزّل نسخة احتياطية كاملة.">
          <ImportForm />
          <hr className="my-6 border-line" />
          <div className="flex flex-wrap gap-3">
            <a href="/api/export/backup" className="btn btn-secondary">
              <Download className="size-4" /> نسخة احتياطية كاملة (xlsx)
            </a>
          </div>
        </Block>

        <form action="/auth/signout" method="post" className="card flex items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-bold">تسجيل الخروج</h2>
            <p className="text-sm text-ink-3">من هذا الجهاز فقط.</p>
          </div>
          <button className="btn btn-danger">
            <LogOut className="size-4" /> خروج
          </button>
        </form>
      </div>
    </>
  );
}
