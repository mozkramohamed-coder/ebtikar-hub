import { Banknote, Bell, Briefcase, LogOut, Shield } from "lucide-react";
import { changePassword } from "@/app/(auth)/actions";
import { requireUser } from "@/lib/data";
import { netOf } from "@/lib/accounts";
import { METHOD_LABELS } from "@/lib/constants";
import { businessName, myJob, mySalary, requireEmployee } from "@/lib/employee";
import { fmtDate, fmtMonth, fmtNum, money } from "@/lib/format";
import { ActionForm, Field, Submit } from "@/components/form";
import { NotificationSettings } from "@/components/notification-settings";
import { RichText } from "@/components/rich-text";
import { isLinked } from "@/lib/team";
import { PasswordInput } from "@/components/password";
import { SwitchButton } from "@/components/space-buttons";
import { Avatar, PageHeader } from "@/components/ui";

export const metadata = { title: "حسابي" };

export default async function AccountPage() {
  const [me, { sb, user }] = await Promise.all([requireEmployee(), requireUser()]);
  const [{ data: prefs }, biz, job, pay] = await Promise.all([sb.from("profiles").select("notify_email, notify_push, daily_digest_hour").eq("id", user.id).maybeSingle(), businessName(me.ownerId), myJob(), mySalary()]);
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
        {isLinked(user) && (
          <section className="card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="min-w-0">
              <h2 className="font-bold">مساحتك الخاصة</h2>
              <p className="text-sm text-ink-3">عملاؤك ومهامك أنت، ولا يراها فريق {biz}.</p>
            </div>
            <div>
              <SwitchButton to="own">الانتقال إليها</SwitchButton>
            </div>
          </section>
        )}
        {job.job_description && (
          <section className="card p-4 sm:p-5" id="job">
            <h2 className="mb-2 flex items-center gap-2 text-lg font-bold">
              <Briefcase className="size-5 text-b-600" aria-hidden /> الوصف الوظيفي
            </h2>
            <RichText text={job.job_description} className="text-ink-2" />
          </section>
        )}
        {pay && (
          <section id="salary" className="card scroll-mt-20 p-4 sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <Banknote className="size-5 text-b-600" aria-hidden /> راتبي
            </h2>
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-page px-3.5 py-2.5">
                <dt className="text-xs text-ink-3">الراتب الشهري</dt>
                <dd className="num font-bold">{money(pay.salary)}</dd>
              </div>
              <div className="rounded-xl bg-page px-3.5 py-2.5">
                <dt className="text-xs text-ink-3">سلف لم تُخصم بعد</dt>
                <dd className="num font-bold">{money(pay.owed)}</dd>
              </div>
            </dl>
            {pay.slips.length ? (
              <ul className="mt-3 divide-y divide-line">
                {pay.slips.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold">{fmtMonth(p.month)}</span>
                      <span className="block text-[13px] text-ink-3">{[`استلمته ${fmtDate(p.paid_at)}`, METHOD_LABELS[p.method]].join(" · ")}</span>
                      {(p.bonus > 0 || p.deduction > 0 || p.advance > 0) && <span className="num block text-[13px] text-ink-3">{[`الراتب ${fmtNum(p.base, 2)}`, p.bonus > 0 && `مكافآت +${fmtNum(p.bonus, 2)}`, p.deduction > 0 && `خصومات −${fmtNum(p.deduction, 2)}`, p.advance > 0 && `سلف −${fmtNum(p.advance, 2)}`].filter(Boolean).join(" · ")}</span>}
                    </span>
                    <span className="num font-bold whitespace-nowrap">{money(netOf(p))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-3">يظهر هنا كل مرتب بعد صرفه.</p>
            )}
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
