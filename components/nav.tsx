"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LogOut, Menu as MenuIcon, Plus, Search, Settings, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { fmtNum } from "@/lib/format";
import { useApp } from "./app-context";
import { openForm } from "./form-host";
import { Menu } from "./menu";
import { NAV, QUICK_ADD } from "./nav-items";
import { openPalette } from "./palette";
import { Avatar, Logo } from "./ui";

interface Counts {
  open: number;
  unread: number;
  /** طلبات موظفين بانتظار الرد */
  requests: number;
}
const active = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
const quick = (acc: boolean) => QUICK_ADD.filter((a) => acc || !a.acc).map((a) => ({ label: a.label, icon: a.icon, ...(a.kind ? { onSelect: () => openForm({ kind: a.kind }) } : { href: a.href }) }));

function NavList({ onNavigate, counts }: { onNavigate?: () => void; counts: Counts }) {
  const path = usePathname();
  const item = ({ href, label, icon: Icon }: (typeof NAV)[number], n = 0, badge = "bg-spark text-navy") => {
    const on = active(path, href);
    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        aria-current={on ? "page" : undefined}
        className={`group relative flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors duration-200 ${on ? "bg-b-600 text-white" : "text-b-200 hover:bg-white/[0.07] hover:text-white"}`}
      >
        <Icon className="size-5 transition-transform duration-200 group-hover:scale-110" aria-hidden />
        <span className="flex-1">{label}</span>
        {n > 0 && (
          <span key={n} className={`num grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold animate-pop ${badge}`}>
            {n > 99 ? "+٩٩" : fmtNum(n)}
          </span>
        )}
      </Link>
    );
  };
  return (
    <nav className="flex flex-col gap-1" aria-label="القائمة الرئيسية">
      {NAV.map((x) => item(x, x.href === "/tasks" ? counts.open : x.href === "/team" ? counts.requests : 0))}
      <span className="my-3 h-px bg-white/10" />
      {item({ href: "/notifications", label: "الإشعارات", icon: Bell }, counts.unread, "bg-bad text-white")}
      {item({ href: "/settings", label: "الإعدادات", icon: Settings })}
    </nav>
  );
}

function Account({ name, email, onNavigate }: { name: string; email: string; onNavigate?: () => void }) {
  return (
    <div className="mt-auto pt-5">
      <div className="flex items-center gap-1 rounded-xl bg-white/5 p-2">
        <Link href="/settings" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 transition-colors hover:bg-white/5">
          <Avatar name={name} className="size-9 !bg-b-600 !text-white" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-white">{name}</span>
            <span className="block truncate text-end text-xs text-b-300" dir="ltr">
              {email}
            </span>
          </span>
        </Link>
        <form action="/auth/signout" method="post">
          <button className="grid size-9 place-items-center rounded-lg text-b-300 transition hover:bg-white/10 hover:text-white" aria-label="تسجيل الخروج" title="تسجيل الخروج">
            <LogOut className="size-[18px]" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar({ name, email, counts }: { name: string; email: string; counts: Counts }) {
  const { acc } = useApp();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col overflow-y-auto bg-navy p-4 [scrollbar-width:thin] lg:flex">
      <Link href="/" className="mb-6 mt-2 block self-start px-2" aria-label="الرئيسية">
        <Logo white className="h-10 w-auto" />
      </Link>
      <div className="mb-4 flex gap-2">
        <button type="button" onClick={openPalette} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-b-200 transition hover:border-white/30 hover:bg-white/10 hover:text-white">
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-start">بحث سريع</span>
          <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 font-sans text-[11px]" dir="ltr">
            Ctrl K
          </kbd>
        </button>
        <Menu label="إضافة سريعة" title="إضافة سريعة" className="grid size-10 shrink-0 place-items-center rounded-xl bg-spark text-navy transition hover:brightness-95 active:scale-90" items={quick(acc)}>
          <Plus className="size-5" strokeWidth={2.5} />
        </Menu>
      </div>
      <NavList counts={counts} />
      <Account name={name} email={email} />
    </aside>
  );
}

/** الشريط العلوي والقائمة الجانبية والشريط السفلي على الجوال */
export function MobileBar({ name, email, counts }: { name: string; email: string; counts: Counts }) {
  const path = usePathname();
  const { acc } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  useEffect(() => ref.current?.close(), [path]);
  const tab = ({ href, label, icon: Icon }: (typeof NAV)[number]) => {
    const on = active(path, href);
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors active:scale-95 ${on ? "text-b-600" : "text-ink-3"}`}>
        <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors duration-300 ${on ? "bg-b-50" : ""}`}>
          <Icon className="size-[21px]" aria-hidden />
        </span>
        {label}
      </Link>
    );
  };
  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <button type="button" className="icon-btn !size-11 !text-ink" onClick={() => ref.current?.showModal()} aria-label="فتح القائمة">
            <MenuIcon className="size-6" />
          </button>
          <Link href="/" aria-label="الرئيسية" className="flex-1">
            <Logo className="h-8 w-auto" />
          </Link>
          <button type="button" className="icon-btn !size-11 !text-ink" onClick={openPalette} aria-label="بحث سريع">
            <Search className="size-[22px]" />
          </button>
          <Link href="/notifications" className="icon-btn relative !size-11 !text-ink" aria-label={`الإشعارات${counts.unread ? ` (${fmtNum(counts.unread)} غير مقروءة)` : ""}`}>
            <Bell className="size-[22px]" />
            {counts.unread > 0 && <span className="absolute end-2.5 top-2.5 size-2.5 rounded-full bg-bad ring-2 ring-surface animate-pop" />}
          </Link>
        </div>
      </header>

      <dialog
        ref={ref}
        aria-label="القائمة"
        onMouseDown={(e) => e.target === ref.current && close()}
        className="sheet drawer-start fixed inset-y-0 start-0 end-auto m-0 h-dvh max-h-dvh w-[84%] max-w-[320px] overflow-y-auto bg-navy p-0 text-white"
      >
        <div className="flex min-h-full flex-col p-4 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-[calc(env(safe-area-inset-top)+16px)]">
          <div className="mb-5 flex items-center justify-between ps-2">
            <Logo white className="h-9 w-auto" />
            <button type="button" onClick={close} className="grid size-11 place-items-center rounded-xl text-white transition hover:bg-white/10" aria-label="إغلاق القائمة">
              <X className="size-6" />
            </button>
          </div>
          <NavList counts={counts} onNavigate={close} />
          <Account name={name} email={email} onNavigate={close} />
        </div>
      </dialog>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="التنقل السريع">
        {tab(NAV[0])}
        {tab(NAV[1])}
        <div className="grid place-items-center">
          <Menu label="إضافة سريعة" className="group grid size-[52px] -translate-y-3 place-items-center rounded-2xl bg-b-600 text-white shadow-[0_8px_20px_rgb(81_70_225/0.4)] transition active:scale-90" items={quick(acc)}>
            <Plus className="size-6" strokeWidth={2.5} />
          </Menu>
        </div>
        {tab(NAV[3])}
        {tab(NAV[2])}
      </nav>
    </>
  );
}
