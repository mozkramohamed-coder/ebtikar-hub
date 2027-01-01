import { Bell, Briefcase, LogOut, Shield } from "lucide-react";
import { changePassword } from "@/app/(auth)/actions";
import { requireUser } from "@/lib/data";
import { businessName, myJob, requireEmployee } from "@/lib/employee";
import { ActionForm, Field, Submit } from "@/components/form";
import { NotificationSettings } from "@/components/notification-settings";
import { RichText } from "@/components/rich-text";
import { PasswordInput } from "@/components/password";
import { Avatar, PageHeader } from "@/components/ui";

export const metadata = { title: "حسابي" };

export default async function AccountPage() {
  const [me, { sb, user }] = await Promise.all([requireEmployee(), requireUser()]);
  const [{ data: prefs }, biz, job] = await Promise.all([sb.from("profiles").select("notify_email, notify_push, daily_digest_hour").eq("id", user.id).maybeSingle(), businessName(me.ownerId), myJob()]);
  return (
    <>
      <PageHeader title="حسابي" />
      <div className="stagger space-y-4">
        <section className="card flex items-center gap-3 p-4 sm:p-5">
          <Avatar name={me.name} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{me.name}</p>
            {job.title && <p className="text-sm font-semibold text-b-700">{job.title}</p>}
            <p className="truncate text-right text-[13px] text-ink-3" dir="ltr">
              {me.email}
            </p>
            <p className="truncate text-[13px] text-ink-3">فريق {biz}</p>
          </div>
        </section>
        {job.job_description && (
          <section className="card p-4 sm:p-5" id="job">
            <h2 className="mb-2 flex items-center gap-2 text-lg font-bold">
              <Briefcase className="size-5 text-b-600" aria-hidden /> الوصف الوظيفي
            </h2>
            <RichText text={job.job_description} className="text-ink-2" />
          </section>
        )}
        <section id="notifications" className="card scroll-mt-20 p-4 sm:p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
            <Bell className="size-5 text-b-600" aria-hidden /> الإشعارات
          </h2>
          <NotificationSettings employee initial={{ notify_email: prefs?.notify_email ?? true, notify_push: prefs?.notify_push ?? true, daily_digest_hour: prefs?.daily_digest_hour ?? 9 }} />
        </section>
        <section className="card p-4 sm:p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
            <Shield className="size-5 text-b-600" aria-hidden /> تغيير كلمة المرور
          </h2>
          <ActionForm action={changePassword} schema="changePassword" successToast className="space-y-4">
            <Field name="current" label="كلمة المرور الحالية" required>
              <PasswordInput name="current" autoComplete="current-password" />
            </Field>
            <Field name="password" label="كلمة المرور الجديدة" required hint="٨ أحرف على الأقل، فيها حرف ورقم.">
              <PasswordInput name="password" meter autoComplete="new-password" />
            </Field>
            <Field name="confirm" label="تأكيد كلمة المرور" required>
              <PasswordInput name="confirm" autoComplete="new-password" />
            </Field>
            <Submit pendingText="جارٍ التغيير…">تغيير كلمة المرور</Submit>
          </ActionForm>
        </section>
        <form action="/auth/signout" method="post">
          <button className="btn btn-danger-ghost w-full">
            <LogOut className="size-4" aria-hidden /> تسجيل الخروج
          </button>
        </form>
      </div>
    </>
  );
}
