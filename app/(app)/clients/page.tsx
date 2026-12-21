import Link from "next/link";
import { Users } from "lucide-react";
import { getData } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import { matches } from "@/lib/search";
import { AddButton } from "@/components/add-buttons";
import { FilterChips } from "@/components/filters";
import { AutoOpen } from "@/components/form-host";
import { SearchBox } from "@/components/search-box";
import { Avatar, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "العملاء" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; new?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const show = sp.show === "archived" ? "archived" : sp.show === "owes" ? "owes" : "active";
  const q = sp.q?.trim().slice(0, 80);
  const openBy = new Map<string, number>();
  for (const t of d.tasks) if (t.status !== "done") openBy.set(t.client_id, (openBy.get(t.client_id) ?? 0) + 1);
  const rows = d.clients
    .map((c) => ({ c, l: d.ledgers.get(c.id)!, open: openBy.get(c.id) ?? 0 }))
    .filter(({ c, l }) => (show === "archived" ? c.archived : show === "owes" ? l.remaining > 0 : !c.archived))
    .filter(({ c }) => !q || matches(`${c.name} ${c.field ?? ""} ${c.phone ?? ""}`, q))
    .sort((a, b) => b.l.remaining - a.l.remaining || a.c.name.localeCompare(b.c.name, "ar"));
  const activeN = d.clients.filter((c) => !c.archived).length;

  return (
    <>
      <PageHeader title="العملاء" subtitle={activeN ? `${count(activeN, "client")} في القائمة النشطة` : "كل من تعمل معهم في مكان واحد"} actions={<AddButton kind="client" />} />
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
        <SearchBox placeholder="ابحث بالاسم أو المجال أو الهاتف" />
        <FilterChips base="/clients" params={{ q: sp.q }} name="show" label="عرض" current={show} options={[["active", "النشطون"], ["owes", "عليهم مستحقات"], ["archived", "المؤرشفون"]]} />
      </div>
      {rows.length === 0 ? (
        <div className="card">
          <Empty
            icon={Users}
            title={q ? "لا نتائج مطابقة" : show === "owes" ? "لا مستحقات على أحد" : show === "archived" ? "لا عملاء مؤرشفين" : "لا عملاء بعد"}
            text={q ? "جرّب كلمة أخرى." : show === "active" ? "أضف أول عميل لتبدأ تسجيل مهامه ودفعاته." : undefined}
            action={!q && show === "active" && <AddButton kind="client" />}
          />
        </div>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {rows.map(({ c, l, open }) => {
            const adv = l.advance > 0 && !l.remaining;
            return (
              <Link key={c.id} href={`/clients/${c.id}`} className="card card-link flex min-w-0 flex-col p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={c.name} className="size-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{c.name}</p>
                    <p className="truncate text-[13px] text-ink-3">{[c.field, c.billing_type === "monthly" ? "اشتراك شهري" : "بالقطعة"].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
                  {[
                    ["مهام مفتوحة", open, ""],
                    ["المدفوع", l.paid, ""],
                    [adv ? "رصيد مقدّم" : "المتبقي", adv ? l.advance : l.remaining, l.remaining > 0 ? "text-warn-ink" : "text-ok-ink"],
                  ].map(([k, v, tone]) => (
                    <div key={k as string}>
                      <p className="text-xs text-ink-3">{k}</p>
                      <p className={`num mt-0.5 font-bold ${tone}`}>{fmtNum(v as number)}</p>
                    </div>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="client" />}
    </>
  );
}
