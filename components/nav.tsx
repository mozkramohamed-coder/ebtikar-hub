"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChartColumn,
  ChevronLeft,
  LayoutGrid,
  ListChecks,
  Menu,
  Package,
  Receipt,
  Settings,
  Sparkles,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Logo, Mark } from "./ui";

export const NAV = [
  { href: "/", label: "الرئيسية", icon: LayoutGrid },
  { href: "/tasks", label: "المهام", icon: ListChecks },
  { href: "/clients", label: "العملاء", icon: Users },
  { href: "/money", label: "المالية", icon: Wallet },
  { href: "/packages", label: "الباقات", icon: Package },
  { href: "/expenses", label: "المصروفات", icon: Receipt },
  { href: "/calendar", label: "التقويم", icon: CalendarDays },
  { href: "/reports", label: "التقارير", icon: ChartColumn },
];

const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function NavList({ onNavigate, counts }: { onNavigate?: () => void; counts: { open: number; unread: number } }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="القائمة الرئيسية">
      {NAV.map(({ href, label, icon: Icon }) => {
        const on = active(path, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={on ? "page" : undefined}
            className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition ${on ? "bg-b-600 text-white" : "text-b-200 hover:bg-white/5 hover:text-white"}`}
          >
            <Icon className="size-5" aria-hidden />
            <span className="flex-1">{label}</span>
            {href === "/tasks" && counts.open > 0 && <span className="num rounded-full bg-spark px-2 text-xs font-bold text-navy">{counts.open}</span>}
            {on && <ChevronLeft className="size-4 text-spark" aria-hidden />}
          </Link>
        );
      })}
      <Link
        href="/assistant"
        onClick={onNavigate}
        className={`mt-3 flex items-center gap-3 rounded-xl border border-[#2b2890] bg-navy-2 p-3 transition hover:border-[color:var(--color-b-400)] ${active(path, "/assistant") ? "ring-2 ring-b-500" : ""}`}
      >
        <span className="grid size-9 place-items-center rounded-lg bg-white">
          <Mark className="size-6" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-white">مساعد ابتكار الذكي</span>
          <span className="block text-xs text-b-300">اسأل أو أضِف بجملة واحدة</span>
        </span>
      </Link>
      <div className="mt-3 border-t border-white/10 pt-3">
        {[
          { href: "/notifications", label: "الإشعارات", icon: Bell, n: counts.unread },
          { href: "/settings", label: "الإعدادات", icon: Settings, n: 0 },
        ].map(({ href, label, icon: Icon, n }) => (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active(path, href) ? "page" : undefined}
            className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold ${active(path, href) ? "bg-white/10 text-white" : "text-b-200 hover:bg-white/5 hover:text-white"}`}
          >
            <Icon className="size-5" aria-hidden />
            <span className="flex-1">{label}</span>
            {n > 0 && <span className="num rounded-full bg-bad px-2 text-xs font-bold text-white">{n}</span>}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Sidebar({ name, email, counts }: { name: string; email: string; counts: { open: number; unread: number } }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col overflow-y-auto bg-navy p-5 lg:flex">
      <Link href="/" className="mb-8 block" aria-label="الرئيسية">
        <Logo white className="h-10 w-auto" />
      </Link>
      <NavList counts={counts} />
      <div className="mt-auto flex items-center gap-3 rounded-xl bg-white/5 p-3">
        <span className="grid size-9 place-items-center rounded-full bg-b-600 font-bold text-white">{name.slice(0, 1)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-white">{name}</span>
          <span className="block truncate text-xs text-b-300" dir="ltr">
            {email}
          </span>
        </span>
      </div>
    </aside>
  );
}

/** الشريط العلوي والقائمة الجانبية والشريط السفلي على الجوال */
export function MobileBar({ counts }: { counts: { open: number; unread: number } }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  const bottom = [NAV[0], NAV[1], { href: "/assistant", label: "المساعد", icon: Sparkles }, NAV[3], NAV[2]];
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <button className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" onClick={() => setOpen(true)} aria-label="فتح القائمة">
          <Menu className="size-6" />
        </button>
        <Link href="/" aria-label="الرئيسية">
          <Logo className="h-8 w-auto" />
        </Link>
        <Link href="/notifications" className="relative grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label={`الإشعارات${counts.unread ? ` (${counts.unread} جديدة)` : ""}`}>
          <Bell className="size-6" />
          {counts.unread > 0 && <span className="absolute end-1.5 top-1.5 size-2.5 rounded-full bg-bad ring-2 ring-surface" />}
        </Link>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="القائمة">
          <button className="absolute inset-0 bg-navy/50 animate-fade" onClick={() => setOpen(false)} aria-label="إغلاق القائمة" />
          <div className="absolute inset-y-0 start-0 w-[86%] max-w-[320px] overflow-y-auto bg-navy p-5 pt-[calc(env(safe-area-inset-top)+20px)] animate-rise">
            <div className="mb-6 flex items-center justify-between">
              <Logo white className="h-9 w-auto" />
              <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-xl text-white hover:bg-white/10" aria-label="إغلاق">
                <X className="size-6" />
              </button>
            </div>
            <NavList counts={counts} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="التنقل السريع">
        {bottom.map(({ href, label, icon: Icon }) => {
          const on = active(path, href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${on ? "text-b-600" : "text-ink-3"}`}>
              {href === "/assistant" ? (
                <span className="-mt-6 grid size-12 place-items-center rounded-2xl bg-navy shadow-[var(--shadow-pop)]">
                  <Mark white className="size-7" />
                </span>
              ) : (
                <Icon className="size-[22px]" aria-hidden />
              )}
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
