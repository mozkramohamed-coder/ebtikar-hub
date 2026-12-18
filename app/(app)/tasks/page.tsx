import Link from "next/link";
import { Download, KanbanSquare, List, ListChecks } from "lucide-react";
import { getData } from "@/lib/data";
import { formOpts } from "@/lib/view";
import { typeLabel, STATUS_LABELS, STATUS_ORDER } from "@/lib/constants";
import { addDays, diffDays, fmtDate, fmtNum, fmtWeekday } from "@/lib/format";
import { filterTasks, parseTaskFilter, taskFilterQuery } from "@/lib/filters";
import { AddButton } from "@/components/add-buttons";
import { FilterChips, LoadMore, pageLimit } from "@/components/filter-chips";
import { SearchBox } from "@/components/search-box";
import { StatusButton, TaskRow } from "@/components/task-row";
import { Empty, PageHeader } from "@/components/ui";
import type { Task } from "@/lib/types";

export const metadata = { title: "المهام" };

type SP = { status?: string; type?: string; client?: string; pay?: string; q?: string; view?: string; limit?: string; new?: string };

export default async function TasksPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const d = await getData();
  const opts = formOpts(d);
  const f = parseTaskFilter(sp);
  const list = filterTasks(d, f);
  const view = sp.view === "board" ? "board" : "list";
  const params = { status: f.status, type: f.type, client: f.client, pay: f.pay, q: f.q, view: view === "board" ? "board" : undefined };
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));

  const row = (t: Task) => (
    <TaskRow
      key={t.id}
      task={t}
      clientName={d.clientMap.get(t.client_id)?.name ?? ""}
      remaining={d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0}
      today={d.today}
      packageName={t.package_id ? pkgName.get(t.package_id) : undefined}
      opts={opts}
    />
  );

  // عرض «يوم بيوم» للمهام المفتوحة: متأخر ← اليوم ← ٧ أيام ← لاحقًا ← بلا موعد
  const byDays = f.status === "open" && view === "list";
  const buckets: { key: string; title: string; tone: string; items: Task[] }[] = [];
  if (byDays) {
    const mk = (key: string, title: string, tone = "text-ink") => {
      const b = { key, title, tone, items: [] as Task[] };
      buckets.push(b);
      return b;
    };
    const overdue = mk("overdue", "متأخرة", "text-bad-ink");
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(d.today, i);
      return { date, b: mk(date, `${i === 0 ? "اليوم" : i === 1 ? "غدًا" : fmtWeekday(date)} · ${fmtDate(date)}`, i === 0 ? "text-warn-ink" : "text-ink") };
    });
    const later = mk("later", "لاحقًا");
    const none = mk("none", "بلا موعد نهائي", "text-ink-3");
    for (const t of list) {
      const b = !t.due_date ? none : diffDays(t.due_date, d.today) < 0 ? overdue : (days.find((x) => x.date === t.due_date)?.b ?? later);
      b.items.push(t);
    }
  }
  const limit = pageLimit(sp.limit);
  const exportHref = `/api/export/tasks?${taskFilterQuery(f)}`;

  return (
    <>
      <PageHeader
        title="المهام"
        subtitle={`${fmtNum(list.length)} مهمة${f.status === "open" ? " مفتوحة" : ""}`}
        actions={
          <>
            <a href={exportHref} className="btn btn-secondary" download>
              <Download className="size-[18px]" /> تصدير إكسل
            </a>
            <AddButton kind="task" {...opts} autoOpen={sp.new === "1"} />
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox placeholder="ابحث في المهام أو العملاء" />
        <div className="ms-auto flex rounded-xl border border-line-2 bg-surface p-1" role="group" aria-label="طريقة العرض">
          {[
            ["list", "قائمة", List],
            ["board", "لوحة", KanbanSquare],
          ].map(([v, l, Icon]) => {
            const I = Icon as typeof List;
            const q = new URLSearchParams(Object.entries({ ...params, view: v === "board" ? "board" : undefined, status: v === "board" ? "all" : f.status }).filter(([, x]) => x) as [string, string][]);
            return (
              <Link key={v as string} href={`/tasks?${q}`} aria-current={view === v ? "true" : undefined} className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${view === v ? "bg-b-600 text-white" : "text-ink-2 hover:bg-surface-2"}`}>
                <I className="size-4" /> {l as string}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="mb-5 space-y-3">
        {view === "list" && (
          <FilterChips
            base="/tasks"
            params={params}
            name="status"
            current={f.status}
            options={[["open", "المفتوحة"], ...STATUS_ORDER.map((s) => [s, STATUS_LABELS[s]] as [string, string]), ["all", "الكل"]]}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <FilterChips base="/tasks" params={params} name="pay" current={f.pay} options={[["all", "كل المدفوعات"], ["owes", "عليها مستحقات"], ["paid", "مدفوعة"]]} />
          <form className="flex flex-wrap gap-2" action="/tasks">
            {Object.entries(params).map(([k, v]) => (k !== "client" && k !== "type" && v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <select name="client" defaultValue={f.client ?? ""} className="field-input h-9 w-auto rounded-full text-sm" aria-label="العميل">
              <option value="">كل العملاء</option>
              {d.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select name="type" defaultValue={f.type ?? ""} className="field-input h-9 w-auto rounded-full text-sm" aria-label="النوع">
              <option value="">كل الأنواع</option>
              {opts.types.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
            </select>
            <button className="btn btn-soft btn-sm">تطبيق</button>
          </form>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card">
          <Empty
            icon={ListChecks}
            title={f.q || f.client || f.type || f.pay !== "all" ? "لا توجد مهام تطابق التصفية" : "لا توجد مهام هنا"}
            text={f.q ? "جرّب كلمة أخرى أو امسح البحث." : "أضف مهمة جديدة أو اطلب من المساعد إضافتها لك."}
            action={<AddButton kind="task" {...opts} />}
          />
        </div>
      ) : view === "board" ? (
        <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
          {STATUS_ORDER.map((s) => {
            const items = list.filter((t) => t.status === s);
            return (
              <section key={s} className="w-[78vw] shrink-0 snap-start rounded-2xl bg-surface-2 p-3 md:w-auto" aria-label={STATUS_LABELS[s]}>
                <h2 className="mb-3 flex items-center justify-between px-1 font-bold">
                  {STATUS_LABELS[s]} <span className="num rounded-full bg-surface px-2 text-sm text-ink-2">{fmtNum(items.length)}</span>
                </h2>
                <div className="space-y-2">
                  {items.slice(0, limit).map((t) => (
                    <div key={t.id} className="card p-3">
                      <p className="font-semibold leading-6">{t.title}</p>
                      <p className="mt-1 text-[13px] text-ink-3">
                        {d.clientMap.get(t.client_id)?.name} · {typeLabel(t.type)}
                        {t.due_date && ` · ${fmtDate(t.due_date)}`}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <StatusButton task={t} compact />
                        {!t.package_id && t.price > 0 && <span className="num text-sm font-bold">{fmtNum(t.price)}</span>}
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && <p className="px-1 py-6 text-center text-sm text-ink-3">لا مهام</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : byDays ? (
        <div className="space-y-5">
          {buckets
            .filter((b) => b.items.length)
            .map((b) => (
              <section key={b.key} className="card overflow-hidden">
                <h2 className={`flex items-center justify-between border-b border-line bg-page/60 px-4 py-3 text-[15px] font-bold ${b.tone}`}>
                  {b.title}
                  <span className="num text-sm font-semibold text-ink-3">{fmtNum(b.items.length)}</span>
                </h2>
                <div className="divide-y divide-line">{b.items.map(row)}</div>
              </section>
            ))}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-line">{list.slice(0, limit).map(row)}</div>
          <LoadMore base="/tasks" params={params} shown={Math.min(limit, list.length)} total={list.length} />
        </div>
      )}
    </>
  );
}
