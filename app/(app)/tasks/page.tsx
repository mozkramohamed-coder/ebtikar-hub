import { CalendarDays, Download, KanbanSquare, ListChecks, Rows3, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { getData } from "@/lib/data";
import { allTypes, STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { fmtNum } from "@/lib/format";
import { filterTasks, parseTaskFilter, taskFilterQuery } from "@/lib/filters";
import { clientGroups, dayGroups, pickables, waiting, type TaskGroup } from "@/lib/task-groups";
import { href } from "@/lib/href";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { AddButton } from "@/components/add-buttons";
import { Board } from "@/components/board";
import { FilterBar, FilterChips, LoadMore, NavSelect, Segmented } from "@/components/filters";
import { AutoOpen, AutoOpenWork } from "@/components/form-host";
import { SearchBox } from "@/components/search-box";
import { PickGroup, SelectTasks, SelectToggle } from "@/components/select-tasks";
import { TaskRow } from "@/components/task-row";
import { ClientAvatar, Empty, PageHeader } from "@/components/ui";
import type { Client, Task } from "@/lib/types";
import Link from "next/link";

/** ما يحتاج انتباهك أولًا، بدل العدد الكلي وحده */
function summary(list: Task[], today: string) {
  const open = list.filter((t) => t.status !== "done");
  const review = open.filter(waiting).length;
  const late = open.filter((t) => t.due_date && t.due_date < today).length;
  const now = open.filter((t) => t.due_date === today).length;
  const none = open.filter((t) => !t.due_date).length;
  const parts = [review && `${count(review, "task")} بانتظار مراجعتك`, late && count(late, "overdue"), now && `${count(now, "task")} اليوم`, none && `${count(none, "task")} بلا موعد`].filter(Boolean);
  return parts.length ? parts.join("، ") : count(list.length, "task");
}

function GroupHead({ count: n, note, add, pick, children }: { count: number; pick?: ReactNode; note?: string; add?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-10 items-center gap-2.5 px-1">
      <h2 className="flex min-w-0 items-center text-[17px] font-bold">{children}</h2>
      <span className="num text-[15px] font-semibold text-ink-3">{fmtNum(n)}</span>
      {note && <p className="min-w-0 truncate text-[13px] text-ink-3 max-sm:hidden">{note}</p>}
      <span className="ms-auto flex shrink-0 items-center gap-1">
        {pick}
        {add}
      </span>
    </div>
  );
}

/** كل عميل في بطاقة، وعلى الشاشة الواسعة بطاقتان متجاورتان بدل صفوف نصفها فارغ */
function ClientCards({ groups, client, row }: { groups: { key: string; items: Task[]; total: number; ids: string[] }[]; client: (id: string) => Client | undefined; row: (t: Task) => ReactNode }) {
  return (
    <div className="@container">
      <div className={`-mb-4 ${groups.length > 1 ? "gap-4 @4xl:columns-2" : ""}`}>
        {groups.map((g) => {
          const c = client(g.key);
          return (
            <section key={g.key} className="card @container mb-4 break-inside-avoid overflow-hidden">
              <div className="flex items-center gap-3 border-b border-line px-4 py-2">
                <h3 className="flex min-w-0 text-[15px] font-bold">
                  <Link href={`/clients/${g.key}`} className="flex min-w-0 items-center gap-3 hover:text-b-700">
                    <ClientAvatar name={c?.name ?? ""} logo={c?.logo_path} className="-mx-1 size-8" />
                    <span className="truncate">{c?.name}</span>
                  </Link>
                </h3>
                <span className="num text-sm text-ink-3">{fmtNum(g.total)}</span>
                <span className="ms-auto -me-2 flex shrink-0 items-center gap-1">
                  <PickGroup ids={g.ids} name={c?.name ?? ""} />
                  <AddButton kind="task" label={`مهمة جديدة: ${c?.name ?? ""}`} iconOnly className="icon-btn" defaults={{ client: g.key }} />
                </span>
              </div>
              <div className="divide-y divide-line">{g.items.map(row)}</div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export const metadata = { title: "المهام" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  const work = sp.work ? d.tasks.find((t) => t.id === sp.work) : undefined;
  const view = sp.view === "board" || sp.view === "client" ? sp.view : "list";
  const f = parseTaskFilter(sp);
  // اللوحة تعرض كل الحالات دائمًا؛ أعمدتها هي الحالات نفسها
  const everything = filterTasks(d, { ...f, status: "all" });
  const list = view === "board" || f.status === "all" ? everything : everything.filter((t) => (f.status === "open" ? t.status !== "done" : t.status === f.status));
  const params = { status: f.status === "open" ? undefined : f.status, type: f.type, client: f.client, member: f.member, pay: f.pay === "all" ? undefined : f.pay, q: f.q, view: view === "list" ? undefined : view };
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));
  const rem = (t: Task) => d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0;
  const name = (t: Task) => d.clientMap.get(t.client_id)?.name ?? "";
  const active = [f.client, f.member, f.type, f.pay !== "all"].filter(Boolean).length;
  const filtered = !!f.q || active > 0;
  const leaves = f.status !== "done" && f.status !== "all";
  const row = (t: Task, o: { showClient?: boolean; dayShown?: boolean } = {}) => (
    <TaskRow key={t.id} task={t} clientName={name(t)} logo={d.clientMap.get(t.client_id)?.logo_path} remaining={rem(t)} today={d.today} packageName={t.package_id ? pkgName.get(t.package_id) : undefined} leaves={leaves} {...o} />
  );
  const counts: Record<string, number> = { open: 0, all: everything.length };
  for (const t of everything) {
    counts[t.status] = (counts[t.status] ?? 0) + 1;
    if (t.status !== "done") counts.open++;
  }

  const limit = pageLimit(sp.limit);
  const groups = view === "client" ? clientGroups(list) : f.status === "open" ? dayGroups(list, d.today) : null;
  // «عرض المزيد» يعدّ الصفوف عبر المجموعات بترتيبها، والعدد بجوار كل عنوان هو عددها الكامل
  let room = limit;
  const shown = (groups ?? ([{ key: "all", items: list }] as TaskGroup[])).flatMap((g) => {
    const items = g.items.slice(0, Math.max(0, room));
    room -= items.length;
    return items.length ? [{ ...g, items, total: g.items.length, ids: g.items.map((t) => t.id) }] : [];
  });

  const canPick = view !== "board" && list.length > 0;
  const pick = canPick ? pickables(list, new Set(shown.flatMap((g) => g.items.map((t) => t.id))), d.today) : { items: [], batches: [] };

  return (
    <>
      <PageHeader
        title="المهام"
        subtitle={list.length ? summary(list, d.today) : "كل شغلك مرتب حسب موعده"}
        actions={
          <>
            <a href={`/api/export/tasks?${taskFilterQuery(view === "board" ? { ...f, status: "all" } : f)}`} className="btn btn-secondary max-sm:!flex-none max-sm:!px-3" download title="تصدير إكسل">
              <Download className="size-[18px]" aria-hidden /> <span className="max-sm:sr-only">تصدير إكسل</span>
            </a>
            <Link href="/tasks/bulk" className="btn btn-secondary">
              <Rows3 className="size-[18px] max-[389px]:hidden" aria-hidden /> إضافة مجمّعة
            </Link>
            <AddButton kind="task" />
          </>
        }
      />

      <FilterBar search={<SearchBox placeholder="ابحث عن مهمة" />} active={active}>
        <NavSelect base="/tasks" params={params} name="client" value={f.client ?? ""} label="العميل" className="md:w-36 xl:w-40" options={[["", "كل العملاء"], ...d.clients.map((c) => [c.id, c.name] as [string, string])]} />
        <NavSelect base="/tasks" params={params} name="type" value={f.type ?? ""} label="النوع" className="md:w-32 xl:w-36" options={[["", "كل الأنواع"], ...allTypes(d.tasks).map((t) => [t, typeLabel(t)] as [string, string])]} />
        <NavSelect base="/tasks" params={params} name="pay" value={f.pay} label="الدفع" className="md:w-36 xl:w-40" options={[["all", "الدفع"], ["owes", "عليها مستحقات"], ["paid", "مدفوعة"]]} />
        {!!d.team?.length && <NavSelect base="/tasks" params={params} name="member" value={f.member ?? ""} label="الموظف" className="md:w-36" options={[["", "كل الفريق"], ...d.team.map((m) => [m.id, m.name] as [string, string])]} />}
        {active > 0 && (
          <Link href={href("/tasks", { status: params.status, view: params.view })} className="btn btn-ghost btn-sm max-md:col-span-full max-md:justify-self-start">
            مسح التصفية
          </Link>
        )}
      </FilterBar>
      <SelectTasks {...pick}>
        <div className="mt-3 mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 md:mb-6">
          <div className="max-md:w-full">
            {view !== "board" && <FilterChips base="/tasks" params={params} name="status" label="الحالة" counts={counts} current={f.status} options={[["open", "المفتوحة"], ...STATUS_ORDER.map((s) => [s, STATUS_LABELS[s]] as [string, string]), ["all", "الكل"]]} />}
          </div>
          <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between xl:ms-auto">
            {canPick && <SelectToggle />}
            <Segmented
              base="/tasks"
              params={params}
              name="view"
              current={view}
              label="طريقة العرض"
              options={[
                { value: "list", label: <span><span className="max-sm:hidden">حسب </span>الموعد</span>, icon: <CalendarDays className="size-4 max-sm:hidden" aria-hidden /> },
                { value: "client", label: <span><span className="max-sm:hidden">حسب </span>العميل</span>, icon: <UsersRound className="size-4 max-sm:hidden" aria-hidden /> },
                { value: "board", label: "لوحة", icon: <KanbanSquare className="size-4 max-sm:hidden" aria-hidden /> },
              ]}
            />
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
        ) : view === "board" ? (
          <Board items={list.map((task) => ({ task, client: name(task), remaining: rem(task) }))} today={d.today} doneHref="/tasks?status=done" />
        ) : (
          <div className="stagger space-y-6 md:space-y-7">
            {view === "client" ? (
              <ClientCards groups={shown} client={(id) => d.clientMap.get(id)} row={(t) => row(t, { showClient: false })} />
            ) : (
              shown.map((g) => (
                <section key={g.key}>
                  {g.title && (
                    <GroupHead count={g.total} note={g.note} pick={<PickGroup ids={g.ids} name={g.title} />} add={g.date && <AddButton kind="task" label={`مهمة جديدة: ${g.title}`} iconOnly className="icon-btn" defaults={{ date: g.date }} />}>
                      <span className={g.tone}>{g.title}</span>
                    </GroupHead>
                  )}
                  {g.key === "none" && g.total > 3 && !f.client ? (
                    <ClientCards groups={clientGroups(g.items).map((k) => ({ ...k, total: k.items.length, ids: k.items.map((t) => t.id) }))} client={(id) => d.clientMap.get(id)} row={(t) => row(t, { showClient: false })} />
                  ) : (
                    <div className="card @container divide-y divide-line overflow-hidden">{g.items.map((t) => row(t, { dayShown: !!g.date }))}</div>
                  )}
                </section>
              ))
            )}
            <LoadMore base="/tasks" params={params} shown={Math.min(limit, list.length)} total={list.length} />
          </div>
        )}
      </SelectTasks>
      {sp.new === "1" && <AutoOpen kind="task" />}
      {work && <AutoOpenWork task={work} />}
    </>
  );
}
