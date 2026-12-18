import Link from "next/link";
import { Users } from "lucide-react";
import { getData } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { FilterChips } from "@/components/filter-chips";
import { SearchBox } from "@/components/search-box";
import { Avatar, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "العملاء" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; new?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const show = sp.show === "archived" ? "archived" : sp.show === "owes" ? "owes" : "active";
  const q = sp.q?.trim().toLowerCase().slice(0, 80);
  const rows = d.clients
    .map((c) => {
      const l = d.ledgers.get(c.id);
      return { c, l, open: d.tasks.filter((t) => t.client_id === c.id && t.status !== "done").length };
    })
    .filter(({ c, l }) => (show === "archived" ? c.archived : !c.archived) && (show !== "owes" || (l?.remaining ?? 0) > 0))
    .filter(({ c }) => !q || `${c.name} ${c.field ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) => (b.l?.remaining ?? 0) - (a.l?.remaining ?? 0) || a.c.name.localeCompare(b.c.name, "ar"));

  return (
    <>
      <PageHeader title="العملاء" subtitle={`${fmtNum(d.clients.filter((c) => !c.archived).length)} عميل نشط`} actions={<AddButton kind="client" autoOpen={sp.new === "1"} />} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchBox placeholder="ابحث بالاسم أو المجال أو الهاتف" />
        <FilterChips base="/clients" params={{ q: sp.q }} name="show" current={show} options={[["active", "النشطون"], ["owes", "عليهم مستحقات"], ["archived", "المؤرشفون"]]} />
      </div>
      {rows.length === 0 ? (
        <div className="card">
          <Empty icon={Users} title={q ? "لا نتائج مطابقة" : "لا يوجد عملاء هنا"} text={q ? "جرّب كلمة أخرى." : "أضف أول عميل لتبدأ تسجيل مهامه ودفعاته."} action={!q && <AddButton kind="client" />} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ c, l, open }) => (
            <Link key={c.id} href={`/clients/${c.id}`} className="card flex flex-col p-4 transition hover:-translate-y-0.5 hover:border-[color:var(--color-b-200)]">
              <div className="flex items-center gap-3">
                <Avatar name={c.name} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{c.name}</p>
                  <p className="truncate text-[13px] text-ink-3">
                    {c.field || "—"} · {c.billing_type === "monthly" ? "اشتراك شهري" : "بالقطعة"}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                <div>
                  <p className="text-xs text-ink-3">مهام مفتوحة</p>
                  <p className="num font-bold">{fmtNum(open)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-3">المدفوع</p>
                  <p className="num font-bold">{fmtNum(l?.paid ?? 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-3">{(l?.advance ?? 0) > 0 && !l?.remaining ? "رصيد مقدّم" : "المتبقي"}</p>
                  <p className={`num font-bold ${(l?.remaining ?? 0) > 0 ? "text-warn-ink" : "text-ok-ink"}`}>{fmtNum((l?.remaining || l?.advance) ?? 0)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
