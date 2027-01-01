import { getData } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import { appOpts } from "@/lib/view";
import { AppProvider } from "@/components/app-context";
import { FormHost } from "@/components/form-host";
import { KeepFresh } from "@/components/keep-fresh";
import { ConfirmHost } from "@/components/modal";
import { MobileBar, Sidebar } from "@/components/nav";
import { Palette } from "@/components/palette";
import { ProgressBar } from "@/components/progress-bar";
import { PwaPrompts } from "@/components/pwa";
import { TeamBar } from "@/components/team-bar";
import { Toaster } from "@/components/toast";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // الطلبان مستقلان فيُرسلان معًا
  const [d, { count }, requests] = await Promise.all([
    getData(),
    supabaseServer().then((sb) => sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)),
    // قبل تشغيل 005_clients_strategy.sql يرجع خطأ فيكون العدد صفرًا
    supabaseServer().then((sb) => sb.from("member_requests").select("id", { count: "exact", head: true }).eq("status", "pending")),
  ]);
  const me = { name: d.displayName, email: d.user.email, counts: { open: d.tasks.filter((t) => t.status !== "done").length, unread: count ?? 0, requests: requests.count ?? 0 } };
  return (
    <AppProvider value={appOpts(d)}>
      <a href="#main" className="sr-only z-[80] rounded-lg bg-navy px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4">
        تخطَّ إلى المحتوى
      </a>
      <div className="flex min-h-dvh overflow-x-clip print:block">
        <Sidebar {...me} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBar {...me} />
          <KeepFresh />
          <TeamBar />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+92px)] pt-5 outline-none md:px-8 md:pt-8 lg:pb-14">
            {children}
          </main>
        </div>
      </div>
      <FormHost />
      <ConfirmHost />
      <Palette />
      <ProgressBar />
      <PwaPrompts />
      <Toaster />
    </AppProvider>
  );
}
