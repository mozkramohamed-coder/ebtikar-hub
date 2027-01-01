import { NotificationsList } from "@/components/notifications-list";

export const metadata = { title: "الإشعارات" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  return <NotificationsList before={(await searchParams).before} base="/notifications" settings="/settings#notifications" subtitle="تذكيرات المهام والمواعيد والمستحقات وتنبيهات الأمان." />;
}
