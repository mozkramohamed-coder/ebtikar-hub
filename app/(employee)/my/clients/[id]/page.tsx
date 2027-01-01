import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { myStrategies } from "@/lib/employee";
import { fmtDate, toCairoDate } from "@/lib/format";
import { StrategyDownload } from "@/components/strategy-file";
import { StrategyView } from "@/components/strategy-view";
import { ClientAvatar, Section } from "@/components/ui";

export const metadata = { title: "استراتيجية العميل" };

export default async function MyClientPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, list] = await Promise.all([params, myStrategies()]);
  const c = list.find((x) => x.client_id === id);
  if (!c) notFound();
  return (
    <>
      <Link href="/my/clients" className="mb-3 inline-flex h-9 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-b-700">
        <ArrowRight className="size-4" aria-hidden /> العملاء
      </Link>
      <div className="mb-5 flex items-center gap-4">
        <ClientAvatar name={c.name} logo={c.logo_path} className="size-16 text-xl" eager />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words">{c.name}</h1>
          {c.field && <p className="text-sm text-ink-3">{c.field}</p>}
        </div>
      </div>
      <Section flush title="الاستراتيجية" hint={c.strategy.updated_at ? `آخر تحديث ${fmtDate(toCairoDate(c.strategy.updated_at))}` : undefined}>
        <StrategyView sections={c.strategy.sections} files={c.strategy.files} fileAction={(f) => <StrategyDownload clientId={c.client_id} f={f} />} />
      </Section>
    </>
  );
}
