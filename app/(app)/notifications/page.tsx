import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { requireUser } from "@/lib/data";
import { markAllRead } from "@/app/notify-actions";
import { NotificationItem } from "@/components/notification-item";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "الإشعارات" };
const PAGE = 30;

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("ar-EG", { numeric: "auto" });
  if (s < 60) return "الآن";
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  if (s < 86400 * 7) return rtf.format(-Math.round(s / 86400), "day");
  return new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" }).format(new Date(iso));
};

/** ترقيم بالمؤشر: (created_at, id) ثابت الترتيب حتى لو وصلت إشعارات جديدة */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { before } = await searchParams;
  const { sb } = await requireUser();
  let q = sb.from("notifications").select("id, kind, title, body, url, read_at, created_at").order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE + 1);
  const [bAt, bId] = (before ?? "").split("|");
  if (bAt && !Number.isNaN(Date.parse(bAt)) && /^[0-9a-f-]{36}$/i.test(bId ?? "")) q = q.or(`created_at.lt.${bAt},and(created_at.eq.${bAt},id.lt.${bId})`);
  const { data } = await q;
  const rows = (data ?? []).slice(0, PAGE);
  const more = (data?.length ?? 0) > PAGE;
  const unread = rows.some((r) => !r.read_at);
  return (
    <>
      <PageHeader
        title="الإشعارات"
        subtitle="تذكيرات المهام والمواعيد والمستحقات وتنبيهات الأمان."
        actions={
          <>
            <Link href="/settings#notifications" className="btn btn-secondary">
              إعدادات الإشعارات
            </Link>
            {unread && (
              <form action={markAllRead}>
                <button className="btn btn-soft">
                  <CheckCheck className="size-[18px]" /> تعليم الكل كمقروء
                </button>
              </form>
            )}
          </>
        }
      />
      {rows.length === 0 ? (
        <div className="card">
          <Empty icon={Bell} title={before ? "لا إشعارات أقدم" : "لا إشعارات بعد"} text="ستصلك هنا وعلى هاتفك تذكيرات المهام المتأخرة والمواعيد وملخص يومي." />
        </div>
      ) : (
        <div className="card overflow-hidden animate-rise">
          <div className="divide-y divide-line">
            {rows.map((n) => (
              <NotificationItem key={n.id} n={n} when={ago(n.created_at)} />
            ))}
          </div>
          {more && (
            <div className="border-t border-line p-3 text-center">
              <Link href={`/notifications?before=${encodeURIComponent(`${rows[rows.length - 1].created_at}|${rows[rows.length - 1].id}`)}`} className="btn btn-secondary btn-sm">
                الأقدم
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}
