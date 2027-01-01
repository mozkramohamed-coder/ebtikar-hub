import { requireUser } from "@/lib/data";
import { myMenu, requireEmployee } from "@/lib/employee";
import { EmployeeNav } from "@/components/employee/shell";
import { KeepFresh } from "@/components/keep-fresh";
import { ConfirmHost } from "@/components/modal";
import { ProgressBar } from "@/components/progress-bar";
import { PwaPrompts } from "@/components/pwa";
import { Toaster } from "@/components/toast";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const [, { count }, menu] = await Promise.all([requireEmployee(), requireUser().then(({ sb }) => sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)), myMenu()]);
  return (
    <div className="min-h-dvh overflow-x-clip">
      <EmployeeNav unread={count ?? 0} {...menu} />
      <KeepFresh />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl px-4 pb-[calc(env(safe-area-inset-bottom)+92px)] pt-5 outline-none md:pb-14 md:pt-8">
        {children}
      </main>
      <ConfirmHost />
      <ProgressBar />
      <PwaPrompts />
      <Toaster />
    </div>
  );
}
