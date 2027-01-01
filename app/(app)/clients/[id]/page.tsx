import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, Banknote, FileSpreadsheet, FileText, HandCoins, ListChecks, Phone, PiggyBank, ReceiptText, Wallet } from "lucide-react";
import { getData } from "@/lib/data";
import { PKG_PREFIX } from "@/lib/balance";
import { METHOD_LABELS } from "@/lib/constants";
import { dueItems } from "@/lib/filters";
import { fmtDate, fmtNum, money } from "@/lib/format";
import { count } from "@/lib/plural";
import { dueSubscriptions } from "@/lib/recurring";
import { pickables } from "@/lib/task-groups";
import { duesText } from "@/lib/whatsapp";
import { AddButton, EditButton } from "@/components/add-buttons";
import { ClientActions } from "@/components/client-actions";
import { Amount } from "@/components/count-up";
import { DeleteButton } from "@/components/delete-button";
import { PayButton } from "@/components/pay-button";
import { PackageToggle } from "@/components/package-toggle";
import { SubscriptionsBanner } from "@/components/recurring";
import { SelectTasks, SelectToggle } from "@/components/select-tasks";
import { TaskRow } from "@/components/task-row";
import { Segmented } from "@/components/filters";
import { Badge, ClientAvatar, Empty, Progress, Section, StatCard, Stats } from "@/components/ui";
import { ClientDetails, ShareTab, StrategyTab } from "./tabs";

type P = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Pick<P, "params">): Promise<Metadata> {
  const { id } = await params;
  return { title: (await getData()).clientMap.get(id)?.name ?? "العميل" };
}

const SHOWN = 15;

export default async function ClientPage({ params, searchParams }: P) {
  const [{ id }, sp, d] = await Promise.all([params, searchParams, getData()]);
  const c = d.clientMap.get(id);
  if (!c) notFound();
  const tab = d.hub && (sp.tab === "strategy" || sp.tab === "share") ? sp.tab : "";
  const l = d.ledgers.get(id)!;
  // المفتوح أولًا بالأقرب موعدًا، ثم أحدث ما سُلّم
  const tasks = d.tasks
    .filter((t) => t.client_id === id)
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.status === "done" ? (b.completed_at ?? "").localeCompare(a.completed_at ?? "") : (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")));
  const openN = tasks.filter((t) => t.status !== "done").length;
  const visible = tasks.slice(0, Math.max(SHOWN, openN));
  const pkgs = d.packages.filter((k) => k.client_id === id);
  const pays = d.payments.filter((p) => p.client_id === id);
  const titles = new Map([...tasks.map((t) => [t.id, t.title] as const), ...pkgs.map((k) => [k.id, `باقة: ${k.name}`] as const)]);
  const pkgName = new Map(pkgs.map((k) => [k.id, k.name]));
  const paidPct = l.total ? (Math.min(l.paid, l.total) / l.total) * 100 : 0;
  const dues = dueItems(d, new Set([id]));
  const waText = l.remaining > 0 ? duesText(c.name, dues, l.remaining, d.profile?.business_name) : null;
  const subs = dueSubscriptions([c], pkgs, d.today).map((x) => ({ id: x.id, name: x.name, fee: x.monthly_fee ?? 0 }));

  const bulkHref = `/tasks/bulk?client=${id}&tab=file`;
  const overview = () => (
    <>
      <Stats>
        <StatCard icon={ListChecks} label="إجمالي العمل" value={<Amount n={l.total} />} hint={tasks.length ? count(tasks.length, "task") : "لا مهام بعد"} />
        <StatCard icon={Banknote} tone="ok" label="المدفوع" value={<Amount n={l.paid} />} hint={pays.length ? count(pays.length, "payment") : "لا دفعات بعد"} />
        <StatCard icon={Wallet} tone={l.remaining > 0 ? "warn" : "ok"} label="المتبقي" value={<Amount n={l.remaining} />} hint={dues.length ? `على ${count(dues.length, "item")}` : "لا شيء مستحق"} />
        <StatCard icon={PiggyBank} label="رصيد مقدّم" value={<Amount n={l.advance} />} hint={l.advance > 0 ? "يُخصم من العمل القادم" : "لا رصيد مسبق"} />
      </Stats>
      {l.total > 0 && (
        <div className="card mt-3 p-4 md:mt-4 md:px-5">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-semibold">نسبة السداد</span>
            <span className="num text-ink-2">{fmtNum(paidPct)}٪</span>
          </div>
          <Progress value={paidPct} tone="bg-ok" />
        </div>
      )}
      {subs.length > 0 && (
        <div className="mt-3 md:mt-4">
          <SubscriptionsBanner clients={subs} />
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <AddButton kind="task" defaults={{ client: id }} />
        <Link href={bulkHref} className="btn btn-secondary">
          <FileSpreadsheet className="size-[18px]" aria-hidden /> مهام من ملف
        </Link>
        <AddButton kind="payment" className="btn btn-secondary" defaults={{ client: id }} />
        <AddButton kind="package" className="btn btn-secondary" defaults={{ client: id }} />
        <Link href={`/reports?client=${id}&period=all`} className={`btn btn-secondary ${dues.length ? "" : "max-sm:col-span-2"}`}>
          <FileText className="size-[18px]" aria-hidden /> كشف حساب
        </Link>
        {dues.length > 0 && (
          <Link href={`/clients/${id}/invoice`} className="btn btn-secondary">
            <ReceiptText className="size-[18px]" aria-hidden /> كشف مستحقات<span className="max-sm:hidden"> للعميل</span>
          </Link>
        )}
      </div>

      <div className="mt-5 grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <SelectTasks className="min-w-0" {...pickables(tasks, new Set(visible.map((t) => t.id)), d.today)}>
          <Section flush title="المهام" action={tasks.length > 0 && <SelectToggle />} hint={tasks.length ? `${openN ? `المفتوح ${fmtNum(openN)} من ` : ""}${fmtNum(tasks.length)}` : undefined}>
            {tasks.length ? (
              <>
                <div className="@container divide-y divide-line">
                  {visible.map((t) => (
                    <TaskRow key={t.id} task={t} clientName={c.name} showClient={false} remaining={l.taskRemaining.get(t.id) ?? 0} today={d.today} packageName={t.package_id ? pkgName.get(t.package_id) : undefined} />
                  ))}
                </div>
                {tasks.length > visible.length && (
                  <div className="border-t border-line p-3 text-center">
                    <Link href={`/tasks?status=all&client=${id}`} className="btn btn-secondary btn-sm">
                      عرض كل المهام ({fmtNum(tasks.length)})
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <Empty icon={ListChecks} title="لا مهام لهذا العميل بعد" text="أضفها واحدة واحدة، أو املأ قالب إكسل وارفعه مرة واحدة." action={<div className="flex flex-wrap justify-center gap-2"><AddButton kind="task" className="btn btn-soft" defaults={{ client: id }} /><Link href={bulkHref} className="btn btn-secondary"><FileSpreadsheet className="size-[18px]" aria-hidden /> مهام من ملف</Link></div>} />
            )}
          </Section>
        </SelectTasks>

        <div className="grid min-w-0 gap-5 md:gap-6">
          <ClientDetails c={c} />
          {c.notes && (
            <Section title="ملاحظات" hint="خاصة بك">
              <p className="whitespace-pre-line text-sm leading-7 break-words text-ink-2">{c.notes}</p>
            </Section>
          )}
          {pkgs.length > 0 && (
            <Section flush title="الباقات" hint={count(pkgs.length, "package")}>
              <ul className="divide-y divide-line">
                {pkgs.slice(0, 6).map((k) => {
                  const key = `${PKG_PREFIX}${k.id}`;
                  const rem = l.taskRemaining.get(key) ?? 0;
                  return (
                    <li key={k.id} className="px-4 py-3 md:px-5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 font-semibold break-words">{k.name}</span>
                        <PackageToggle id={k.id} done={k.status === "done"} />
                      </div>
                      <div className="mt-1 flex min-h-9 items-center justify-between gap-2">
                        <span className="num text-sm text-ink-2">
                          {money(k.price)} · {rem > 0 ? <span className="text-warn-ink">متبقٍ {fmtNum(rem)}</span> : <span className="text-ok-ink">مدفوعة</span>}
                        </span>
                        {rem > 0 && <PayButton client={id} target={key} amount={rem} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {pkgs.length > 6 && (
                <div className="border-t border-line p-3 text-center">
                  <Link href={`/packages?show=all&client=${id}`} className="btn btn-secondary btn-sm">
                    كل الباقات ({fmtNum(pkgs.length)})
                  </Link>
                </div>
              )}
            </Section>
          )}
          <Section flush title="آخر الدفعات">
            {pays.length ? (
              <>
                <ul className="divide-y divide-line">
                  {pays.slice(0, 8).map((p) => (
                    <li key={p.id} data-row={p.id} className="collapsible">
                      <div>
                        <div className="flex items-center gap-2 py-2.5 pe-2 ps-4 md:ps-5">
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="num block font-bold">{money(p.amount)}</span>
                            <span className="block truncate text-[13px] text-ink-3">{[fmtDate(p.paid_at), METHOD_LABELS[p.method], titles.get(p.task_id ?? p.package_id ?? "") ?? "دفعة عامة", p.note].filter(Boolean).join(" · ")}</span>
                          </span>
                          <EditButton req={{ kind: "payment", item: p, itemTitle: titles.get(p.task_id ?? p.package_id ?? "") }} label="تعديل الدفعة" />
                          <DeleteButton kind="payment" id={p.id} title="حذف الدفعة؟" text={`سيُحذف تسجيل دفعة ${money(p.amount)}، ويعود المبلغ إلى المستحقات.`} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                {pays.length > 8 && (
                  <div className="border-t border-line p-3 text-center">
                    <Link href={`/money/dues?tab=payments&client=${id}`} className="btn btn-secondary btn-sm">
                      كل الدفعات ({fmtNum(pays.length)})
                    </Link>
                  </div>
                )}
              </>
            ) : (
              <Empty icon={HandCoins} title="لا دفعات بعد" />
            )}
          </Section>
        </div>
      </div>
    </>
  );

  return (
    <>
      <Link href="/clients" className="mb-3 inline-flex h-9 items-center gap-1 text-sm font-semibold text-ink-2 hover:text-b-700">
        <ArrowRight className="size-4" aria-hidden /> العملاء
      </Link>
      <div className="card mb-3 flex flex-wrap items-center gap-4 p-4 md:mb-4 md:p-5">
        <ClientAvatar name={c.name} logo={c.logo_path} className={c.logo_path ? "size-16 md:size-20" : "size-14 text-xl"} eager />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold md:text-2xl">
            <span className="min-w-0 break-words">{c.name}</span>
            {c.archived && <Badge className="bg-surface-2 text-ink-2">مؤرشف</Badge>}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
            {c.field && <span>{c.field}</span>}
            <span>{c.billing_type === "monthly" ? `اشتراك شهري ${money(c.monthly_fee ?? 0)}` : "بالقطعة"}</span>
            {c.phone && (
              <a href={`tel:${c.phone}`} className="num inline-flex items-center gap-1 hover:text-b-700" dir="ltr">
                <Phone className="size-3.5" aria-hidden /> {c.phone}
              </a>
            )}
          </p>
        </div>
        <ClientActions client={c} waText={waText} />
      </div>
      {d.hub && (
        <div className="mb-3 md:mb-4 md:max-w-lg">
          <Segmented
            base={`/clients/${id}`}
            params={{}}
            name="tab"
            label="أقسام ملف العميل"
            current={tab}
            options={[
              { value: "", label: "نظرة عامة" },
              { value: "strategy", label: "الاستراتيجية" },
              { value: "share", label: "صفحة العميل" },
            ]}
          />
        </div>
      )}
      {tab === "strategy" ? <StrategyTab id={id} /> : tab === "share" ? <ShareTab id={id} /> : overview()}
    </>
  );
}
