import Link from "next/link";
import { Users } from "lucide-react";
import { getData } from "@/lib/data";
import { fmtNum, money } from "@/lib/format";
import { count } from "@/lib/plural";
import { matches } from "@/lib/search";
import { AddButton } from "@/components/add-buttons";
import { FilterChips, NavSelect } from "@/components/filters";
import { AutoOpen } from "@/components/form-host";
import { SearchBox } from "@/components/search-box";
import { DueLabel } from "@/components/task-row";
import { ClientAvatar, Empty, PageHeader } from "@/components/ui";
import type { Task } from "@/lib/types";

export const metadata = { title: "العملاء" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; kind?: string; new?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const show = sp.show === "archived" ? "archived" : sp.show === "owes" ? "owes" : "active";
  const q = sp.q?.trim().slice(0, 80);
  const kind = d.hub && (sp.kind === "company" || sp.kind === "person") ? sp.kind : "";
  const openBy = new Map<string, Task[]>();
  for (const t of d.tasks) if (t.status !== "done") openBy.set(t.client_id, [...(openBy.get(t.client_id) ?? []), t]);
  for (const l of openBy.values()) l.sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const rows = d.clients
    .map((c) => ({ c, l: d.ledgers.get(c.id)!, open: openBy.get(c.id) ?? [] }))
    .filter(({ c, l }) => (show === "archived" ? c.archived : show === "owes" ? l.remaining > 0 : !c.archived))
    .filter(({ c }) => !kind || c.kind === kind)
    .filter(({ c }) => !q || matches(`${c.name} ${c.field ?? ""} ${c.phone ?? ""} ${c.contact_name ?? ""}`, q))
    .sort((a, b) => b.l.remaining - a.l.remaining || a.c.name.localeCompare(b.c.name, "ar"));
  const owed = d.clients.reduce((s, c) => s + (c.archived ? 0 : d.ledgers.get(c.id)!.remaining), 0);
  const activeN = d.clients.filter((c) => !c.archived).length;

  return (
    <>
      <PageHeader
        title="العملاء" subtitle={activeN ? [count(activeN, "client"), owed > 0 && `المستحق عليهم ${money(owed)}`].filter(Boolean).join(" · ") : "كل من تعمل معهم في مكان واحد"} actions={
          <>
            {d.hub && activeN > 0 && <AddButton kind="logos" className="btn btn-secondary" />}
            <AddButton kind="client" />
          </>
        }
      />
      {!d.hub && activeN > 0 && (
        <p className="mb-5 rounded-2xl bg-b-50 p-4 text-sm leading-7 text-b-800">
          <b>خطوة واحدة لتفعيل الشعارات والاستراتيجيات وصفحة العميل:</b> شغّل ملف <span dir="ltr">supabase/update.sql</span> مرة واحدة من محرر SQL في Supabase، ثم حدّث هذه الصفحة.
        </p>
      )}
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <SearchBox placeholder="ابحث بالاسم أو المجال أو الهاتف" />
        <FilterChips base="/clients" params={{ q: sp.q, kind }} name="show" label="عرض" current={show} options={[["active", "النشطون"], ["owes", "عليهم مستحقات"], ["archived", "المؤرشفون"]]} />
        {d.hub && <NavSelect base="/clients" params={{ q: sp.q, show }} name="kind" label="نوع العميل" value={kind} className="md:!w-44" options={[["", "الشركات والأشخاص"], ["company", "شركات"], ["person", "أشخاص"]]} />}
      </div>
      {rows.length === 0 ? (
        <div className="card">
          <Empty
            icon={Users}
            title={q || kind ? "لا نتائج مطابقة" : show === "owes" ? "لا مستحقات على أحد" : show === "archived" ? "لا عملاء مؤرشفين" : "لا عملاء بعد"}
            text={q ? "جرّب كلمة أخرى." : kind ? "حدّد نوع العميل من «تعديل» في ملفه ليظهر هنا." : show === "active" ? "أضف أول عميل لتبدأ تسجيل مهامه ودفعاته." : undefined}
            action={!q && !kind && show === "active" && <AddButton kind="client" />}
          />
        </div>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {rows.map(({ c, l, open }) => {
            const adv = l.advance > 0 && !l.remaining;
            return (
              <Link key={c.id} href={`/clients/${c.id}`} className="card card-link flex min-w-0 flex-col p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <ClientAvatar name={c.name} logo={c.logo_path} className="size-12" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{c.name}</p>
                    <p className="truncate text-[13px] text-ink-3">{[c.field, c.billing_type === "monthly" ? "اشتراك شهري" : "بالقطعة", c.pay_day && `الدفع يوم ${fmtNum(c.pay_day)}`].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3">
                  <div className="min-w-0">
                    <p className="text-xs text-ink-3">{adv ? "رصيد مقدّم" : "عليه الآن"}</p>
                    <p className={`num mt-0.5 text-lg font-bold ${l.remaining > 0 ? "text-warn-ink" : "text-ok-ink"}`}>{money(adv ? l.advance : l.remaining)}</p>
                  </div>
                  <p className="num shrink-0 pb-0.5 text-[13px] text-ink-3">المدفوع {fmtNum(l.paid)}</p>
                </div>
                <div className="mt-3 flex-1 rounded-xl bg-page px-3 py-2.5">
                  <p className="text-xs font-semibold text-ink-3">{open.length ? `${count(open.length, "task")} ${open.length === 2 ? "مفتوحتان" : "مفتوحة"}` : "لا مهام مفتوحة"}</p>
                  {open.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {open.slice(0, 3).map((t) => (
                        <li key={t.id} className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 truncate">{t.title}</span>
                          <span className="shrink-0 text-xs text-ink-3">
                            <DueLabel task={t} today={d.today} />
                          </span>
                        </li>
                      ))}
                      {open.length > 3 && <li className="text-xs text-b-700">و{count(open.length - 3, "task")} أخرى</li>}
                    </ul>
                  )}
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
