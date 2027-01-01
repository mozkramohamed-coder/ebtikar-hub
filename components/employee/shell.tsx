"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Inbox, ListChecks, UserRound, Users } from "lucide-react";
import { fmtNum } from "@/lib/format";
import { Logo } from "../ui";

const TABS = [
  { href: "/my", label: "مهامي", icon: ListChecks },
  { href: "/my/clients", label: "العملاء", icon: Users },
  { href: "/my/requests", label: "طلباتي", icon: Inbox },
  { href: "/my/notifications", label: "الإشعارات", icon: Bell },
  { href: "/my/account", label: "حسابي", icon: UserRound },
];

/** شريط علوي على الكمبيوتر، وشريط سفلي على الجوال */
export function EmployeeNav({ unread, clients, requests }: { unread: number; clients: boolean; requests: boolean }) {
  const path = usePathname();
  const tabs = TABS.filter((t) => (t.href === "/my/clients" ? clients : t.href === "/my/requests" ? requests : true));
  const on = (href: string) => (href === "/my" ? path === "/my" || path.startsWith("/my/t/") : path.startsWith(href));
  const dot = (href: string) => href === "/my/notifications" && unread > 0;
  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 md:h-16">
          <Link href="/my" aria-label="مهامي">
            <Logo className="h-8 w-auto md:h-9" />
          </Link>
          <nav className="hidden gap-1 md:flex" aria-label="القائمة">
            {tabs.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition ${on(href) ? "bg-b-50 text-b-700" : "text-ink-2 hover:bg-surface-2"}`}>
                <Icon className="size-[18px]" aria-hidden />
                {label}
                {dot(href) && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1.5 text-xs font-bold text-white">{fmtNum(unread)}</span>}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="التنقل السريع">
        {tabs.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors active:scale-95 ${on(href) ? "text-b-600" : "text-ink-3"}`}>
            <span className={`relative grid h-7 w-14 place-items-center rounded-full transition-colors duration-300 ${on(href) ? "bg-b-50" : ""}`}>
              <Icon className="size-[21px]" aria-hidden />
              {dot(href) && <span className="absolute end-3.5 top-0.5 size-2.5 rounded-full bg-bad ring-2 ring-surface" />}
            </span>
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
