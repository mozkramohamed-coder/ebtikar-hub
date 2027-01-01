import { NotificationsList } from "@/components/notifications-list";

export const metadata = { title: "الإشعارات" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  return <NotificationsList before={(await searchParams).before} base="/my/notifications" settings="/my/account#notifications" subtitle="المهام الجديدة وطلبات التعديل والمواعيد." />;
}
