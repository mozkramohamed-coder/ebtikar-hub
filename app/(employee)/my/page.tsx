import Link from "next/link";
import { ChevronLeft, ListChecks, MessageSquareWarning } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { businessName, myTasks, requireEmployee, type MyTask } from "@/lib/employee";
import { fmtDate, fmtNum, toCairoDate, todayCairo } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { FilterChips, LoadMore } from "@/components/filters";
import { DueLabel } from "@/components/task-row";
import { Badge, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "مهامي" };

export default async function MyTasksPage({ searchParams }: { searchParams: Promise<{ tab?: string; limit?: string }> }) {
  const sp = await searchParams;
  const done = sp.tab === "done";
  const limit = pageLimit(sp.limit);
  const me = await requireEmployee();
  const [{ list, total }, biz] = await Promise.all([myTasks(done, limit), businessName(me.ownerId)]);
  const today = todayCairo();

  const groups: [string, string, MyTask[]][] = done
    ? [["", "", list]]
    : [
        ["مطلوب تعديلها", "text-warn-ink", list.filter((t) => t.returned)],
        ["متأخرة", "text-bad-ink", list.filter((t) => !t.returned && t.status !== "review" && !!t.due_date && t.due_date < today)],
        ["اليوم", "text-warn-ink", list.filter((t) => !t.returned && t.status !== "review" && t.due_date === today)],
        ["قادمة", "text-ink", list.filter((t) => !t.returned && t.status !== "review" && (!t.due_date || t.due_date > today))],
        ["سلّمتها وتنتظر المراجعة", "text-ink-2", list.filter((t) => t.status === "review")],
      ];

  return (
    <>
      <PageHeader title={`أهلًا ${me.name.split(" ")[0]}`} subtitle={done || !total ? `فريق ${biz}` : `${count(total, "task")} مع فريق ${biz}`} />
      <div className="mb-5">
        <FilterChips base="/my" params={{}} name="tab" label="العرض" current={done ? "done" : ""} options={[["", "الحالية"], ["done", "المكتملة"]]} />
      </div>
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={ListChecks} title={done ? "لا مهام مكتملة بعد" : "لا مهام عليك الآن"} text={done ? "تظهر هنا المهام بعد اعتمادها." : "سيصلك إشعار عند إسناد مهمة جديدة إليك."} />
        </div>
      ) : (
        <div className="stagger space-y-4">
          {groups
            .filter(([, , l]) => l.length)
            .map(([title, tone, l]) => (
              <section key={title} className="card overflow-hidden">
                {title && (
                  <h2 className={`flex items-center justify-between border-b border-line bg-page/70 px-4 py-2.5 text-[15px] font-bold ${tone}`}>
                    {title}
                    <span className="num text-sm font-semibold text-ink-3">{fmtNum(l.length)}</span>
                  </h2>
                )}
                <ul className="divide-y divide-line">
                  {l.map((t) => (
                    <li key={t.id}>
                      <Link href={`/my/t/${t.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-page/70">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold break-words">{t.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] text-ink-3">
                            {t.client && <span className="max-w-full truncate font-semibold text-ink-2">{t.client}</span>}
                            <span>{typeLabel(t.type)}</span>
                            {done ? t.completed_at && <span>اعتُمدت {fmtDate(toCairoDate(t.completed_at))}</span> : t.status === "review" ? t.due_date && <span>{fmtDate(t.due_date)}</span> : <DueLabel task={t} today={today} />}
                          </span>
                        </span>
                        {t.returned ? (
                          <Badge className="bg-warn-bg text-warn-ink">
                            <MessageSquareWarning className="size-3.5" aria-hidden /> تعديل
                          </Badge>
                        ) : (
                          !done && <Badge className={STATUS_COLORS[t.status]}>{STATUS_LABELS[t.status]}</Badge>
                        )}
                        <ChevronLeft className="size-[18px] shrink-0 text-ink-3" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          {total > list.length && (
            <div className="card">
              <LoadMore base="/my" params={{ tab: done ? "done" : undefined }} shown={list.length} total={total} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
