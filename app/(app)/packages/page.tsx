import Link from "next/link";
import { ChevronDown, Package as PackageIcon } from "lucide-react";
import { getData } from "@/lib/data";
import { PKG_PREFIX } from "@/lib/balance";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { fmtDateFull, fmtNum, toCairoDate } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { dueSubscriptions } from "@/lib/recurring";
import { AddButton, EditButton } from "@/components/add-buttons";
import { DeleteButton } from "@/components/delete-button";
import { FilterChips, LoadMore, NavSelect } from "@/components/filters";
import { PackageToggle } from "@/components/package-toggle";
import { PayButton } from "@/components/pay-button";
import { SubscriptionsBanner } from "@/components/recurring";
import { Badge, Empty, PageHeader, Progress } from "@/components/ui";

export const metadata = { title: "الباقات" };

export default async function PackagesPage({ searchParams }: { searchParams: Promise<{ show?: string; client?: string; limit?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const show = sp.show === "done" ? "done" : sp.show === "all" ? "all" : "active";
  const client = sp.client && d.clientMap.has(sp.client) ? sp.client : undefined;
  const list = d.packages.filter((k) => (show === "all" || k.status === show) && (!client || k.client_id === client));
  const limit = pageLimit(sp.limit, 24);
  const params = { show: show === "active" ? undefined : show, client };
  const withPkgs = [...new Set(d.packages.map((k) => k.client_id))].map((id) => [id, d.clientMap.get(id)?.name ?? ""] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ar"));
  const subs = dueSubscriptions(d.clients, d.packages, d.today).map((c) => ({ id: c.id, name: c.name, fee: c.monthly_fee ?? 0 }));
  const tasksBy = new Map<string, typeof d.tasks>();
  for (const t of d.tasks) if (t.package_id) tasksBy.set(t.package_id, [...(tasksBy.get(t.package_id) ?? []), t]);
  return (
    <>
      <PageHeader title="الباقات" subtitle="مجموعة مهام بسعر واحد، تُحاسب بندًا واحدًا." actions={<AddButton kind="package" />} />
      {subs.length > 0 && (
        <div className="mb-5">
          <SubscriptionsBanner clients={subs} />
        </div>
      )}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <FilterChips base="/packages" params={params} name="show" label="عرض" current={show} options={[["active", "الجارية"], ["done", "المنتهية"], ["all", "الكل"]]} />
        {withPkgs.length > 1 && <NavSelect base="/packages" params={params} name="client" value={client ?? ""} label="العميل" className="md:w-52" options={[["", "كل العملاء"], ...withPkgs]} />}
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={PackageIcon} title={show === "active" ? "لا باقات جارية" : "لا باقات هنا"} text="الباقة مناسبة للعملاء الشهريين: أضف الباقة ثم اربط بها مهام الشهر." action={<AddButton kind="package" className="btn btn-soft" />} />
        </div>
      ) : (
        <>
          <div className="stagger grid items-start gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
            {list.slice(0, limit).map((k) => {
              const tasks = tasksBy.get(k.id) ?? [];
              const doneN = tasks.filter((t) => t.status === "done").length;
              const key = `${PKG_PREFIX}${k.id}`;
              const rem = d.ledgers.get(k.client_id)?.taskRemaining.get(key) ?? 0;
              return (
                <article key={k.id} data-row={k.id} className="card min-w-0 transition duration-300 data-[leaving=true]:scale-95 data-[leaving=true]:opacity-0">
                  <div className="p-4 md:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-bold break-words">{k.name}</h2>
                        <Link href={`/clients/${k.client_id}`} className="block truncate text-sm text-ink-3 hover:text-b-700">
                          {d.clientMap.get(k.client_id)?.name}
                        </Link>
                      </div>
                      <PackageToggle id={k.id} done={k.status === "done"} />
                    </div>
                    <div className="mt-4">
                      <div className="mb-1.5 flex justify-between gap-2 text-[13px]">
                        <span className="font-semibold text-ink-2">{tasks.length ? `سُلّم ${fmtNum(doneN)} من ${fmtNum(tasks.length)}` : "لا مهام بعد"}</span>
                        <span className="text-ink-3">بدأت {fmtDateFull(toCairoDate(k.created_at))}</span>
                      </div>
                      <Progress value={tasks.length ? (doneN / tasks.length) * 100 : 0} tone={tasks.length && doneN === tasks.length ? "bg-ok" : "bg-b-600"} />
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <span className="num">
                        <b className="text-lg">{fmtNum(k.price)}</b> <span className="text-xs text-ink-3">ج.م</span>
                        <span className={`block text-[13px] ${rem > 0 ? "text-warn-ink" : "text-ok-ink"}`}>{rem > 0 ? `متبقٍ ${fmtNum(rem)}` : "مدفوعة"}</span>
                      </span>
                      {rem > 0 && <PayButton client={k.client_id} target={key} amount={rem} />}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 border-t border-line px-2 py-1.5">
                    <AddButton kind="task" label="مهمة" className="btn btn-ghost btn-sm" defaults={{ client: k.client_id, pkg: k.id }} />
                    <span className="flex-1" />
                    <EditButton req={{ kind: "package", item: k }} label="تعديل الباقة" />
                    <DeleteButton kind="package" id={k.id} title="حذف الباقة؟" text={`ستُحذف «${k.name}». تبقى مهامها مستقلة بسعر صفر، وتصبح الدفعات المرتبطة بها دفعات عامة.`} />
                  </div>
                  {tasks.length > 0 && (
                    <details className="group border-t border-line">
                      <summary className="flex h-11 list-none items-center justify-between px-4 text-sm font-semibold text-ink-2 transition-colors hover:bg-page md:px-5 [&::-webkit-details-marker]:hidden">
                        {count(tasks.length, "task")}
                        <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden />
                      </summary>
                      <ul className="divide-y divide-line border-t border-line">
                        {tasks.map((t) => (
                          <li key={t.id} className="flex items-center gap-2 py-1.5 pe-2 ps-4 text-sm md:ps-5">
                            <span className={`min-w-0 flex-1 truncate ${t.status === "done" ? "text-ink-3 line-through" : ""}`}>{t.title}</span>
                            <Badge className={STATUS_COLORS[t.status]}>{STATUS_LABELS[t.status]}</Badge>
                            <EditButton req={{ kind: "task", item: t }} label="تعديل المهمة" />
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
          {list.length > limit && (
            <div className="card mt-4">
              <LoadMore base="/packages" params={params} shown={limit} total={list.length} step={24} />
            </div>
          )}
        </>
      )}
    </>
  );
}
