import Link from "next/link";
import { DatabaseZap, UsersRound } from "lucide-react";
import { getData } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import { AddButton } from "@/components/add-buttons";
import { AutoOpen } from "@/components/form-host";
import { MemberMenu } from "@/components/member-menu";
import { Avatar, Badge, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "الفريق" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const [sp, d] = await Promise.all([searchParams, getData()]);
  if (!d.team)
    return (
      <>
        <PageHeader title="الفريق" subtitle="حسابات الموظفين ومهامهم" />
        <div className="card">
          <Empty icon={DatabaseZap} title="خطوة واحدة لتفعيل الفريق" text="شغّل ملف supabase/migrations/004_team.sql مرة واحدة من محرر SQL في Supabase، ثم حدّث هذه الصفحة." />
        </div>
      </>
    );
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
      {d.team.length === 0 ? (
        <div className="card">
          <Empty icon={UsersRound} title="لا موظفين بعد" text="أنشئ حسابًا لكل موظف: يرى مهامه ومواعيدها، ويسلّم عمله منها، وتصلك إشعارات بكل تسليم." action={<AddButton kind="member" />} />
        </div>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {d.team.map((m) => {
            const s = stats.get(m.id)!;
            return (
              <article key={m.id} className={`card min-w-0 p-4 ${m.active ? "" : "bg-page"}`} data-member={m.id}>
                <div className="flex items-center gap-3">
                  <Avatar name={m.name} className={`size-11 ${m.active ? "" : "opacity-50"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-bold">
                      <span className="truncate">{m.name}</span>
                      {!m.active && <Badge className="bg-surface-2 text-ink-2">موقوف</Badge>}
                    </p>
                    <p className="truncate text-right text-[13px] text-ink-3" dir="ltr">
                      {m.email}
                    </p>
                  </div>
                  <MemberMenu m={m} />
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
              </article>
            );
          })}
        </div>
      )}
      {sp.new === "1" && <AutoOpen kind="member" />}
    </>
  );
}
