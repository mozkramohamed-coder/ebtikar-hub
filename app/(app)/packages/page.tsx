import Link from "next/link";
import { Package as PackageIcon } from "lucide-react";
import { getData } from "@/lib/data";
import { formOpts } from "@/lib/view";
import { PKG_PREFIX } from "@/lib/balance";
import { fmtDate, fmtNum } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { DeleteButton } from "@/components/delete-button";
import { FilterChips } from "@/components/filter-chips";
import { PackageToggle } from "@/components/package-toggle";
import { PayRemaining } from "@/components/pay-remaining";
import { Empty, PageHeader, Progress } from "@/components/ui";

export const metadata = { title: "الباقات" };

export default async function PackagesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const opts = formOpts(d);
  const show = sp.show === "done" ? "done" : sp.show === "all" ? "all" : "active";
  const list = d.packages.filter((k) => show === "all" || k.status === show);
  return (
    <>
      <PageHeader title="الباقات" subtitle="مجموعة مهام بسعر واحد، تُحاسب بندًا واحدًا." actions={<AddButton kind="package" clients={opts.clients} />} />
      <div className="mb-5">
        <FilterChips base="/packages" params={{}} name="show" current={show} options={[["active", "الجارية"], ["done", "المنتهية"], ["all", "الكل"]]} />
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={PackageIcon} title="لا توجد باقات هنا" text="الباقة مفيدة للعملاء الشهريين: أضف الباقة ثم اربط بها مهام الشهر." action={<AddButton kind="package" clients={opts.clients} />} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((k) => {
            const tasks = d.tasks.filter((t) => t.package_id === k.id);
            const doneN = tasks.filter((t) => t.status === "done").length;
            const l = d.ledgers.get(k.client_id);
            const key = `${PKG_PREFIX}${k.id}`;
            const rem = l?.taskRemaining.get(key) ?? 0;
            return (
              <div key={k.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold">{k.name}</p>
                    <Link href={`/clients/${k.client_id}`} className="text-sm text-ink-3 hover:text-b-700">
                      {d.clientMap.get(k.client_id)?.name}
                    </Link>
                  </div>
                  <PackageToggle id={k.id} done={k.status === "done"} />
                </div>
                <div className="mt-4">
                  <div className="mb-1.5 flex justify-between text-sm text-ink-2">
                    <span>
                      المهام: {fmtNum(doneN)} من {fmtNum(tasks.length)}
                    </span>
                    <span className="text-xs text-ink-3">بدأت {fmtDate(k.created_at)}</span>
                  </div>
                  <Progress value={tasks.length ? (doneN / tasks.length) * 100 : 0} />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="num text-sm">
                    <b>{fmtNum(k.price)}</b> ج.م · {rem > 0 ? <span className="text-warn-ink">متبقٍ {fmtNum(rem)}</span> : <span className="text-ok-ink">مدفوعة</span>}
                  </span>
                  <span className="flex items-center gap-1">
                    {rem > 0 && <PayRemaining clientId={k.client_id} itemKey={key} />}
                    <DeleteButton kind="package" id={k.id} title="حذف الباقة؟" text="ستبقى مهامها كمهام مستقلة بسعر صفر، والدفعات المرتبطة بها تصبح عامة." />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
