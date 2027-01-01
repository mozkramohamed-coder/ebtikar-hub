import Link from "next/link";
import { ChevronLeft, Target } from "lucide-react";
import { myStrategies } from "@/lib/employee";
import { fmtDate, toCairoDate } from "@/lib/format";
import { ClientAvatar, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "العملاء" };

export default async function MyClientsPage() {
  const list = await myStrategies();
  return (
    <>
      <PageHeader title="العملاء" subtitle="استراتيجيات العملاء التي أتاحها لك مديرك." />
      {list.length === 0 ? (
        <div className="card">
          <Empty icon={Target} title="لا استراتيجيات متاحة لك الآن" text="يصلك إشعار عندما يتيح لك مديرك استراتيجية عميل." />
        </div>
      ) : (
        <ul className="stagger space-y-3">
          {list.map((c) => (
            <li key={c.client_id}>
              <Link href={`/my/clients/${c.client_id}`} className="card card-link flex items-center gap-3 p-4">
                <ClientAvatar name={c.name} logo={c.logo_path} className="size-12" />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold break-words">{c.name}</span>
                  <span className="block text-[13px] text-ink-3">{[c.field, c.strategy.updated_at && `آخر تحديث ${fmtDate(toCairoDate(c.strategy.updated_at))}`].filter(Boolean).join(" · ")}</span>
                </span>
                <ChevronLeft className="size-[18px] shrink-0 text-ink-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
