import { getData } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import { MobileBar, Sidebar } from "@/components/nav";
import { PwaPrompts } from "@/components/pwa";
import { Toaster } from "@/components/toast";
import { AiFab } from "@/components/ai-fab";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // الطلبان مستقلان فيُرسلان معًا
  const [d, { count }] = await Promise.all([
    getData(),
    supabaseServer().then((sb) => sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)),
  ]);
  const counts = { open: d.tasks.filter((t) => t.status !== "done").length, unread: count ?? 0 };
  return (
    <div className="flex min-h-dvh">
      <Sidebar name={d.displayName} email={d.user.email} counts={counts} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileBar counts={counts} />
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-28 pt-5 md:px-8 md:pt-8 lg:pb-12">{children}</main>
      </div>
      <AiFab />
      <PwaPrompts />
      <Toaster />
    </div>
  );
}
