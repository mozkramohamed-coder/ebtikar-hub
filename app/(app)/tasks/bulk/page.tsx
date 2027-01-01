import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BulkTasks } from "@/components/bulk-tasks";
import { PageHeader } from "@/components/ui";
import { getData } from "@/lib/data";
import { dupKey } from "@/lib/quick-tasks";
import { addDays } from "@/lib/format";

export const metadata = { title: "إضافة مهام دفعة واحدة" };

export default async function BulkPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const d = await getData();
  // لتنبيه المستخدم إن رفع الملف نفسه مرتين: المفتوحة، وما أُضيف خلال ٦٠ يومًا
  const since = addDays(d.today, -60);
  const existing = d.tasks.filter((t) => t.status !== "done" || t.created_at >= since).map((t) => dupKey(t.client_id, t.title, t.due_date));
  const c = sp.client ? d.clientMap.get(sp.client) : undefined;
  return (
    <>
      <Link href={c ? `/clients/${c.id}` : "/tasks"} className="mb-3 inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-ink-2 transition hover:text-ink">
        <ArrowRight className="size-4 shrink-0" aria-hidden /> <span className="truncate">{c ? c.name : "المهام"}</span>
      </Link>
      <PageHeader title={c ? `مهام ${c.name} دفعة واحدة` : "إضافة مهام دفعة واحدة"} subtitle={`${c ? "ارفع ملف إكسل أو اكتبها سطرًا سطرًا" : "اكتبها سطرًا سطرًا أو ارفع ملف إكسل"}، وراجعها قبل الحفظ.`} />
      <BulkTasks existing={existing} initialTab={sp.tab === "file" ? "file" : "text"} client={c && { id: c.id, name: c.name }} />
    </>
  );
}
