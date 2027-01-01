import { Inbox } from "lucide-react";
import { redirect } from "next/navigation";
import { myRequests } from "@/lib/employee";
import { pageLimit } from "@/lib/page-limit";
import { CancelRequest, RequestForm } from "@/components/employee/request-form";
import { LoadMore } from "@/components/filters";
import { RequestCard } from "@/components/request-card";
import { Empty, PageHeader, Section } from "@/components/ui";

export const metadata = { title: "طلباتي" };

export default async function MyRequestsPage({ searchParams }: { searchParams: Promise<{ limit?: string }> }) {
  const r = await myRequests(pageLimit((await searchParams).limit, 20));
  if (!r) redirect("/my");
  return (
    <>
      <PageHeader title="طلباتي" subtitle="أرسل طلبك إلى مديرك، ويصلك الرد هنا وفي الإشعارات." />
      <div className="space-y-4">
        <Section title="طلب جديد">
          <RequestForm />
        </Section>
        {r.list.length === 0 ? (
          <div className="card">
            <Empty icon={Inbox} title="لا طلبات بعد" text="تظهر هنا طلباتك والرد عليها." />
          </div>
        ) : (
          <>
            <h2 className="pt-2 text-lg font-bold">الطلبات السابقة</h2>
            {r.list.map((x) => (
              <RequestCard key={x.id} r={x}>
                {x.status === "pending" && <CancelRequest id={x.id} />}
              </RequestCard>
            ))}
            {r.total > r.list.length && (
              <div className="card">
                <LoadMore base="/my/requests" params={{}} shown={r.list.length} total={r.total} step={20} />
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
