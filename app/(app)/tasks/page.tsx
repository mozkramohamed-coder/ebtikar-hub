import { Download, KanbanSquare, List, ListChecks, Rows3 } from "lucide-react";
import { getData } from "@/lib/data";
import { allTypes, STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { addDays, diffDays, fmtDate, fmtNum, fmtWeekday } from "@/lib/format";
import { filterTasks, parseTaskFilter, taskFilterQuery } from "@/lib/filters";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { AddButton } from "@/components/add-buttons";
import { Board } from "@/components/board";
import { FilterChips, LoadMore, NavSelect, Segmented } from "@/components/filters";
import { AutoOpen, AutoOpenWork } from "@/components/form-host";
import { SearchBox } from "@/components/search-box";
import { TaskRow } from "@/components/task-row";
import { Empty, PageHeader } from "@/components/ui";
import type { Task } from "@/lib/types";
import Link from "next/link";

export const metadata = { title: "المهام" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const work = sp.work ? d.tasks.find((t) => t.id === sp.work) : undefined;
  const board = sp.view === "board";
  const f = parseTaskFilter(sp);
  // اللوحة تعرض كل الحالات دائمًا؛ أعمدتها هي الحالات نفسها
  const list = filterTasks(d, board ? { ...f, status: "all" } : f);
  const params = { status: f.status === "open" ? undefined : f.status, type: f.type, client: f.client, member: f.member, pay: f.pay === "all" ? undefined : f.pay, q: f.q, view: board ? "board" : undefined };
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));
  const rem = (t: Task) => d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0;
  const name = (t: Task) => d.clientMap.get(t.client_id)?.name ?? "";
  const filtered = !!(f.q || f.client || f.member || f.type || f.pay !== "all");
  const row = (t: Task) => <TaskRow key={t.id} task={t} clientName={name(t)} remaining={rem(t)} today={d.today} packageName={t.package_id ? pkgName.get(t.package_id) : undefined} />;

  // عرض «يوم بيوم» للمهام المفتوحة: متأخر ← اليوم ← ٧ أيام ← لاحقًا ← بلا موعد
  const byDays = f.status === "open" && !board;
  const limit = pageLimit(sp.limit);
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
    const none = mk("none", "بلا موعد نهائي", "text-ink-2");
    for (const t of list.slice(0, limit)) (!t.due_date ? none : diffDays(t.due_date, d.today) < 0 ? overdue : (days.find((x) => x.date === t.due_date)?.b ?? later)).items.push(t);
  }

  return (
    <>
      <PageHeader
        title="المهام"
        subtitle={list.length ? `${count(list.length, "task")}${byDays ? (list.length === 1 ? " مفتوحة" : list.length === 2 ? " مفتوحتان" : " مفتوحة") : ""}` : "كل شغلك مرتب حسب موعده"}
        actions={
          <>
            <a href={`/api/export/tasks?${taskFilterQuery(board ? { ...f, status: "all" } : f)}`} className="btn btn-secondary max-sm:!flex-none max-sm:!px-3" download title="تصدير إكسل">
              <Download className="size-[18px]" aria-hidden /> <span className="max-sm:sr-only">تصدير إكسل</span>
            </a>
            <Link href="/tasks/bulk" className="btn btn-secondary">
              <Rows3 className="size-[18px] max-[389px]:hidden" aria-hidden /> إضافة مجمّعة
            </Link>
            <AddButton kind="task" />
          </>
        }
      />

      <div className="mb-3 flex items-center gap-3">
        <SearchBox placeholder="ابحث عن مهمة" />
        <div className="ms-auto">
          <Segmented
            base="/tasks"
            params={params}
            name="view"
            current={board ? "board" : "list"}
            label="طريقة العرض"
            options={[
              { value: "list", label: "قائمة", icon: <List className="size-4" aria-hidden /> },
              { value: "board", label: "لوحة", icon: <KanbanSquare className="size-4" aria-hidden /> },
            ]}
          />
        </div>
      </div>

      <div className="mb-5 space-y-2.5">
        {!board && <FilterChips base="/tasks" params={params} name="status" label="الحالة" current={f.status} options={[["open", "المفتوحة"], ...STATUS_ORDER.map((s) => [s, STATUS_LABELS[s]] as [string, string]), ["all", "الكل"]]} />}
        <div className={`grid gap-2 md:flex ${d.team?.length ? "grid-cols-2" : "grid-cols-3"}`}>
          <NavSelect base="/tasks" params={params} name="client" value={f.client ?? ""} label="العميل" className="md:w-48" options={[["", "العملاء"], ...d.clients.map((c) => [c.id, c.name] as [string, string])]} />
          <NavSelect base="/tasks" params={params} name="type" value={f.type ?? ""} label="النوع" className="md:w-40" options={[["", "الأنواع"], ...allTypes(d.tasks).map((t) => [t, typeLabel(t)] as [string, string])]} />
          <NavSelect base="/tasks" params={params} name="pay" value={f.pay} label="الدفع" className="md:w-44" options={[["all", "الدفع"], ["owes", "عليها مستحقات"], ["paid", "مدفوعة"]]} />
          {!!d.team?.length && <NavSelect base="/tasks" params={params} name="member" value={f.member ?? ""} label="الموظف" className="md:w-44" options={[["", "الفريق"], ...d.team.map((m) => [m.id, m.name] as [string, string])]} />}
          {filtered && (
            <Link href={`/tasks${board ? "?view=board" : f.status !== "open" ? `?status=${f.status}` : ""}`} className="btn btn-ghost btn-sm col-span-full justify-self-start">
              مسح التصفية
            </Link>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card">
          <Empty
            icon={ListChecks}
            title={filtered ? "لا مهام تطابق التصفية" : "لا مهام هنا"}
            text={f.q ? "جرّب كلمة أخرى أو امسح البحث." : filtered ? "غيّر التصفية أو امسحها لترى باقي المهام." : "أضف مهمة وحدّد موعدها، ونذكّرك بها قبل أن تتأخر."}
            action={!filtered && <div className="flex flex-wrap justify-center gap-2"><AddButton kind="task" /><Link href="/tasks/bulk" className="btn btn-secondary"><Rows3 className="size-[18px]" aria-hidden /> إضافة مجمّعة</Link></div>}
          />
        </div>
      ) : board ? (
        <Board items={list.map((task) => ({ task, client: name(task), remaining: rem(task) }))} today={d.today} doneHref="/tasks?status=done" />
      ) : byDays ? (
        <div className="stagger space-y-4 md:space-y-5">
          {buckets
            .filter((b) => b.items.length)
            .map((b) => (
              <section key={b.key} className="card overflow-hidden">
                <h2 className={`flex items-center justify-between border-b border-line bg-page/70 px-4 py-2.5 text-[15px] font-bold md:px-5 ${b.tone}`}>
                  {b.title}
                  <span className="num text-sm font-semibold text-ink-3">{fmtNum(b.items.length)}</span>
                </h2>
                <div className="divide-y divide-line">{b.items.map(row)}</div>
              </section>
            ))}
          {list.length > limit && (
            <div className="card">
              <LoadMore base="/tasks" params={params} shown={limit} total={list.length} />
            </div>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden animate-rise">
          <div className="divide-y divide-line">{list.slice(0, limit).map(row)}</div>
          <LoadMore base="/tasks" params={params} shown={Math.min(limit, list.length)} total={list.length} />
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="task" />}
      {work && <AutoOpenWork task={work} />}
    </>
  );
}
