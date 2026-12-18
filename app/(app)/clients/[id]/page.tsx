import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, Phone } from "lucide-react";
import { getData } from "@/lib/data";
import { formOpts, dueOpts } from "@/lib/view";
import { PKG_PREFIX } from "@/lib/balance";
import { METHOD_LABELS } from "@/lib/constants";
import { fmtDate, fmtNum, money } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { ClientActions } from "@/components/client-actions";
import { PayRemaining } from "@/components/pay-remaining";
import { TaskRow } from "@/components/task-row";
import { Avatar, Badge, Empty, Progress, Section, StatCard } from "@/components/ui";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getData();
  const c = d.clientMap.get(id);
  if (!c) notFound();
  const l = d.ledgers.get(id)!;
  const opts = formOpts(d);
  const tasks = d.tasks.filter((t) => t.client_id === id);
  const pkgs = d.packages.filter((k) => k.client_id === id);
  const pays = d.payments.filter((p) => p.client_id === id);
  const pkgName = new Map(pkgs.map((k) => [k.id, k.name]));
  const paidPct = l.total ? (Math.min(l.paid, l.total) / l.total) * 100 : 0;
  const waText =
    l.remaining > 0
      ? `مرحبًا ${c.name}،\nنذكّركم بأن المبلغ المتبقي لدينا هو ${fmtNum(l.remaining)} جنيه.\nيمكنكم التحويل عبر فودافون كاش أو إنستاباي. شكرًا لتعاملكم معنا.`
      : null;

  return (
    <>
      <Link href="/clients" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-ink-2 hover:text-b-700">
        <ArrowRight className="size-4" /> العملاء
      </Link>
      <div className="card mb-6 flex flex-wrap items-center gap-4 p-5">
        <Avatar name={c.name} className="size-14 text-xl" />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
            {c.name}
            {c.archived && <Badge className="bg-surface-2 text-ink-2">مؤرشف</Badge>}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
            {c.field && <span>{c.field}</span>}
            <span>{c.billing_type === "monthly" ? `اشتراك شهري ${fmtNum(c.monthly_fee ?? 0)} ج.م` : "بالقطعة"}</span>
            {c.phone && (
              <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-b-700" dir="ltr">
                <Phone className="size-3.5" /> {c.phone}
              </a>
            )}
          </p>
        </div>
        <ClientActions client={c} waText={waText} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <StatCard label="إجمالي الشغل" value={money(l.total)} />
        <StatCard label="المدفوع" value={money(l.paid)} tone="ok" />
        <StatCard label="المتبقي" value={money(l.remaining)} tone={l.remaining > 0 ? "warn" : "ok"} />
        <StatCard label="رصيد مقدّم" value={money(l.advance)} />
      </div>
      {l.total > 0 && (
        <div className="card mt-4 p-4">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-semibold">نسبة السداد</span>
            <span className="num text-ink-2">{fmtNum(paidPct)}٪</span>
          </div>
          <Progress value={paidPct} tone="bg-ok" />
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <AddButton kind="task" {...opts} defaultClient={id} />
        <AddButton kind="payment" variant="btn-secondary" clients={opts.clients} dues={dueOpts(d)} today={d.today} defaultClient={id} />
        <AddButton kind="package" variant="btn-secondary" clients={opts.clients} defaultClient={id} />
        <Link href={`/reports?type=client&client=${id}&period=all`} className="btn btn-secondary">
          <FileText className="size-[18px]" /> كشف حساب
        </Link>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_400px]">
        <Section title={`المهام (${fmtNum(tasks.length)})`} className="!p-0 [&>div:first-child]:px-5 [&>div:first-child]:pt-5">
          {tasks.length ? (
            <div className="divide-y divide-line border-t border-line">
              {tasks.slice(0, 100).map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  clientName={c.name}
                  showClient={false}
                  remaining={l.taskRemaining.get(t.id) ?? 0}
                  today={d.today}
                  packageName={t.package_id ? pkgName.get(t.package_id) : undefined}
                  opts={opts}
                />
              ))}
              {tasks.length > 100 && (
                <p className="p-3 text-center text-sm">
                  <Link href={`/tasks?status=all&client=${id}`} className="font-semibold text-b-700">
                    عرض كل المهام ({fmtNum(tasks.length)})
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <Empty title="لا مهام لهذا العميل بعد" />
          )}
        </Section>

        <div className="space-y-6">
          {pkgs.length > 0 && (
            <Section title="الباقات">
              <ul className="space-y-3">
                {pkgs.map((k) => {
                  const rem = l.taskRemaining.get(`${PKG_PREFIX}${k.id}`) ?? 0;
                  return (
                    <li key={k.id} className="rounded-xl border border-line p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{k.name}</span>
                        <Badge className={k.status === "done" ? "bg-ok-bg text-ok-ink" : "bg-b-50 text-b-700"}>{k.status === "done" ? "منتهية" : "جارية"}</Badge>
                      </div>
                      <p className="num mt-1 text-sm text-ink-2">
                        {fmtNum(k.price)} ج.م · {rem > 0 ? <span className="text-warn-ink">متبقٍ {fmtNum(rem)}</span> : <span className="text-ok-ink">مدفوعة</span>}
                      </p>
                      {rem > 0 && (
                        <div className="mt-2">
                          <PayRemaining clientId={id} itemKey={`${PKG_PREFIX}${k.id}`} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
          <Section title="آخر الدفعات">
            {pays.length ? (
              <ul className="divide-y divide-line">
                {pays.slice(0, 12).map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span>
                      <span className="num block font-bold">{money(p.amount)}</span>
                      <span className="text-xs text-ink-3">
                        {METHOD_LABELS[p.method]} · {fmtDate(p.paid_at)}
                      </span>
                    </span>
                    {p.note && <span className="max-w-[45%] truncate text-xs text-ink-3">{p.note}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">لا دفعات بعد.</p>
            )}
          </Section>
          {c.notes && (
            <Section title="ملاحظات">
              <p className="whitespace-pre-line text-sm leading-7 text-ink-2">{c.notes}</p>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
