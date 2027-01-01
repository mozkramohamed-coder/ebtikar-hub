"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { MONEY_TABS } from "../nav-items";

const Busy = () => <span aria-hidden className={`absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-current transition-opacity ${useLinkStatus().pending ? "opacity-60" : "opacity-0"}`} />;

/** أقسام الحسابات: ثابتة في مكانها أثناء التنقل بينها */
export function MoneyTabs() {
  const path = usePathname();
  return (
    <nav aria-label="أقسام الحسابات" className="no-print mb-5 flex rounded-2xl border border-line-2 bg-surface p-1 md:mb-6 md:max-w-2xl">
      {MONEY_TABS.map(({ href, label, icon: Icon }) => {
        const on = path === href;
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative flex h-10 flex-auto items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold whitespace-nowrap transition duration-200 sm:flex-1 sm:text-sm ${on ? "bg-b-600 text-white" : "text-ink-2 hover:bg-surface-2"}`}>
            <Icon className="size-4 max-sm:hidden" aria-hidden />
            {label}
            <Busy />
          </Link>
        );
      })}
    </nav>
  );
}
