import Link from "next/link";
import { DatabaseZap, Inbox, UsersRound } from "lucide-react";
import { getData, requireUser, type Data } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { pageLimit } from "@/lib/page-limit";
import { count } from "@/lib/plural";
import { REQUEST_COLS, type MemberRequest } from "@/lib/requests";
import { pendingInvites } from "@/lib/team";
import { AddButton } from "@/components/add-buttons";
import { LoadMore, Segmented } from "@/components/filters";
import { AutoOpen } from "@/components/form-host";
import { JobButton } from "@/components/job-button";
import { MemberMenu } from "@/components/member-menu";
import { RecordAdvance } from "@/components/money/actions";
import { RequestCard } from "@/components/request-card";
import { RequestDecide } from "@/components/request-decide";
import { Avatar, Badge, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "الفريق" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ new?: string; tab?: string; limit?: string }> }) {
  const [sp, d] = await Promise.all([searchParams, getData()]);
  if (!d.team)
    return (
      <>
        <PageHeader title="الفريق" subtitle="حسابات الموظفين ومهامهم" />
        <div className="card">
          <Empty icon={DatabaseZap} title="خطوة واحدة لتفعيل الفريق" text="شغّل ملف supabase/update.sql مرة واحدة من محرر SQL في Supabase، ثم حدّث هذه الصفحة." />
        </div>
      </>
    );
  const showRequests = d.hub && sp.tab === "requests";
  const { sb } = await requireUser();
  const names = new Map(d.team.map((m) => [m.id, m.name]));
  const limit = pageLimit(sp.limit, 20);
  const requests = (only: "pending" | "past") => {
    const q = sb.from("member_requests").select(`${REQUEST_COLS}, member_id`, { count: "exact" });
    return only === "pending" ? q.eq("status", "pending").order("created_at").limit(200) : q.in("status", ["approved", "rejected"]).order("decided_at", { ascending: false }).order("id").limit(limit);
  };
  // العدد فقط في تبويب الموظفين، والطلبات كاملة في تبويبها
  const [waiting, past, invited] = await Promise.all([
    showRequests ? requests("pending") : d.hub ? sb.from("member_requests").select("id", { count: "exact", head: true }).eq("status", "pending") : null,
    showRequests ? requests("past") : null,
    showRequests ? new Set<string>() : pendingInvites(d.user.id, d.team.filter((m) => !m.active).map((m) => m.id)),
  ]);
  const waitingN = waiting?.count ?? 0;
  const stats = new Map(d.team.map((m) => [m.id, { open: 0, late: 0, review: 0 }]));
  for (const t of d.tasks) {
    const s = t.assignment && stats.get(t.assignment.member_id);
    if (!s || t.status === "done") continue;
    s.open++;
    if (t.status === "review") s.review++;
    else if (t.due_date && t.due_date < d.today) s.late++;
  }
  return (
    <>
      <PageHeader title="الفريق" subtitle={d.team.length ? `${count(d.team.length, "member")} في فريقك` : "أسند المهام وتابع تسليمها"} actions={d.team.length > 0 && <AddButton kind="member" />} />
      {d.hub && d.team.length > 0 && (
        <div className="mb-5 md:max-w-sm">
          <Segmented
            base="/team"
            params={{}}
            name="tab"
            label="العرض"
            current={showRequests ? "requests" : ""}
            options={[
              { value: "", label: "الموظفون" },
              { value: "requests", label: waitingN ? `الطلبات (${fmtNum(waitingN)})` : "الطلبات" },
            ]}
          />
        </div>
      )}
      {showRequests ? (
        <Requests d={d} pending={(waiting?.data ?? []) as unknown as Req[]} past={(past?.data ?? []) as unknown as Req[]} total={past?.count ?? 0} names={names} />
      ) : d.team.length === 0 ? (
        <div className="card">
          <Empty icon={UsersRound} title="لا موظفين بعد" text="أنشئ حسابًا لكل موظف: يرى مهامه ومواعيدها، ويسلّم عمله منها، وتصلك إشعارات بكل تسليم." action={<AddButton kind="member" />} />
        </div>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {d.team.map((m) => {
            const s = stats.get(m.id)!;
            return (
              <article key={m.id} className={`card flex min-w-0 flex-col p-4 ${m.active ? "" : "bg-page"}`} data-member={m.id}>
                <div className="flex items-center gap-3">
                  <Avatar name={m.name} className={`size-11 ${m.active ? "" : "opacity-50"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-bold">
                      <span className="truncate">{m.name}</span>
                      {!m.active && (invited.has(m.id) ? <Badge className="bg-warn-bg text-warn-ink">بانتظار القبول</Badge> : <Badge className="bg-surface-2 text-ink-2">موقوف</Badge>)}
                    </p>
                    {m.title && <p className="truncate text-sm font-semibold text-b-700">{m.title}</p>}
                    <p className="truncate text-right text-[13px] text-ink-3" dir="ltr">
                      {m.email}
                    </p>
                  </div>
                  <MemberMenu m={m} hub={d.hub} pending={invited.has(m.id)} />
                </div>
                <div className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
                  {(
                    [
                      ["مفتوحة", s.open, `/tasks?member=${m.id}`, ""],
                      ["للمراجعة", s.review, `/tasks?member=${m.id}&status=review`, s.review ? "text-b-700" : ""],
                      ["متأخرة", s.late, `/tasks?member=${m.id}`, s.late ? "text-bad-ink" : ""],
                    ] as const
                  ).map(([k, v, href, tone]) => (
                    <Link key={k} href={href} className="rounded-lg transition hover:bg-page">
                      <span className="block text-xs text-ink-3">{k}</span>
                      <span className={`num mt-0.5 block font-bold ${tone}`}>{fmtNum(v)}</span>
                    </Link>
                  ))}
                </div>
                {d.hub && (
                  <div className="mt-auto pt-3">
                    <JobButton m={m} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="member" />}
    </>
  );
}

type Req = MemberRequest & { member_id: string };
function Requests({ d, pending, past, total, names }: { d: Data; pending: Req[]; past: Req[]; total: number; names: Map<string, string> }) {
  const who = (r: Req) => names.get(r.member_id) ?? "موظف";
  // الموافقة وعد؛ والسلفة تدخل الحسابات حين يُسجَّل صرفها
  const paid = new Set(d.entries.map((e) => e.request_id));
  const staffOf = new Map(d.staff.map((s) => [s.member_id, s.id]));
  if (!pending.length && !past.length)
    return (
      <div className="card">
        <Empty icon={Inbox} title="لا طلبات" text="يرسل الموظف من حسابه طلب إجازة أو تمديد موعد أو غيرهما، فيظهر هنا ويصلك إشعار." />
      </div>
    );
  return (
    <div className="max-w-3xl space-y-4">
      {pending.length > 0 ? (
        pending.map((r) => (
          <RequestCard key={r.id} r={r} who={who(r)}>
            <RequestDecide id={r.id} name={who(r)} />
          </RequestCard>
        ))
      ) : (
        <p className="card p-4 text-ink-2">رددت على كل الطلبات.</p>
      )}
      {past.length > 0 && (
        <>
          <h2 className="pt-2 text-lg font-bold">الطلبات السابقة</h2>
          {past.map((r) => (
            <RequestCard key={r.id} r={r} who={who(r)}>
              {d.acc && r.type === "advance" && r.status === "approved" && names.has(r.member_id) && !paid.has(r.id) && <RecordAdvance request={r.id} member={r.member_id} staff={staffOf.get(r.member_id) ?? null} amount={r.amount && Number(r.amount)} />}
            </RequestCard>
          ))}
          {total > past.length && (
            <div className="card">
              <LoadMore base="/team" params={{ tab: "requests" }} shown={past.length} total={total} step={20} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
