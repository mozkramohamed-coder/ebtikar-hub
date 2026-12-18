import { Logo, Mark } from "@/components/ui";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="mb-10 lg:hidden">
          <Logo className="h-9 w-auto" />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center animate-rise">{children}</div>
        <p className="mt-10 text-center text-xs text-ink-3">© {new Date().getFullYear()} ابتكار للحلول الرقمية</p>
      </main>
      <aside className="relative hidden overflow-hidden bg-gradient-to-bl from-b-600 to-navy p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -bottom-24 -start-24 w-[560px] opacity-10">
          <Mark className="h-auto w-full" white />
        </div>
        <Logo white className="h-12 w-auto self-start" />
        <div className="mt-auto">
          <p className="text-[40px] font-bold leading-tight">أعمالك وأموالك كلها</p>
          <p className="text-[40px] font-bold leading-tight text-spark">في مكان واحد.</p>
          <p className="mt-4 max-w-md text-lg leading-8 text-b-100">العملاء والمهام والدفعات والباقات والتقارير، مع مساعد ذكي يضيف ويحسب ويجيب عنك.</p>
        </div>
      </aside>
    </div>
  );
}
