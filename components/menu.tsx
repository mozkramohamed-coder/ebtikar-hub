"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
  active?: boolean;
}

/** قائمة منبثقة في الطبقة العليا (لا يقصّها أي إطار)، تعمل بلوحة المفاتيح وتُغلق بالضغط خارجها */
export function Menu({ label, items, className = "icon-btn", title, children, disabled }: { label: string; items: MenuItem[]; className?: string; title?: string; children: ReactNode; disabled?: boolean }) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); // العناصر تُرسم عند الفتح فقط، فلا تثقل القوائم الطويلة

  // المتصفح يفتح القائمة وحده لو ضُغط الزر قبل اكتمال تحميل الصفحة؛ نرسم عناصرها حينها
  useEffect(() => {
    if (pop.current?.matches(":popover-open")) setOpen(true);
  }, []);

  const place = () => {
    const b = btn.current!.getBoundingClientRect();
    const m = pop.current!;
    const w = m.offsetWidth, h = m.offsetHeight;
    // تُفتح تحت الزر ومحاذية له، وتنقلب لأعلى إن لم تتسع الشاشة
    const left = Math.min(Math.max(8, b.left + b.width / 2 < window.innerWidth / 2 ? b.left : b.right - w), window.innerWidth - w - 8);
    const below = b.bottom + 6 + h < window.innerHeight - 8;
    m.style.left = `${left}px`;
    m.style.top = `${below ? b.bottom + 6 : Math.max(8, b.top - h - 6)}px`;
  };
  const focusAt = (i: number) => {
    const els = [...pop.current!.querySelectorAll<HTMLElement>("[role=menuitem]")];
    els[(i + els.length) % els.length]?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    focusAt(0);
    const hide = (e: Event) => {
      // resize يأتي من window وليس عنصرًا في الصفحة
      if (!(e.target instanceof Node && pop.current?.contains(e.target))) pop.current?.hidePopover();
    };
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  return (
    <>
      <button ref={btn} type="button" disabled={disabled} popoverTarget={id} className={className} aria-label={label} title={title} aria-haspopup="menu">
        {children}
      </button>
      <div
        ref={pop}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="menu min-w-48 rounded-2xl border border-line bg-surface p-1.5 text-ink shadow-[var(--shadow-pop)]"
        onToggle={(e) => setOpen(e.newState === "open")}
        onKeyDown={(e) => {
          const els = [...pop.current!.querySelectorAll<HTMLElement>("[role=menuitem]")];
          const i = els.indexOf(document.activeElement as HTMLElement);
          if (e.key === "ArrowDown") focusAt(i + 1);
          else if (e.key === "ArrowUp") focusAt(i - 1);
          else if (e.key === "Tab") pop.current?.hidePopover();
          else return;
          e.preventDefault();
        }}
      >
        {open && items.map(({ label: l, icon: Icon, onSelect, href, danger, active }) => {
          const cls = `flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-start text-sm font-semibold transition outline-none ${danger ? "text-bad-ink hover:bg-bad-bg focus-visible:bg-bad-bg" : "hover:bg-surface-2 focus-visible:bg-surface-2"} ${active ? "bg-b-50 text-b-700" : ""}`;
          const inner = (
            <>
              {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
              {l}
            </>
          );
          if (href?.startsWith("/"))
            return (
              <Link key={l} role="menuitem" href={href} className={cls} onClick={() => pop.current?.hidePopover()}>
                {inner}
              </Link>
            );
          return href ? (
            <a key={l} role="menuitem" href={href} target="_blank" rel="noopener noreferrer" className={cls} onClick={() => pop.current?.hidePopover()}>
              {inner}
            </a>
          ) : (
            <button
              key={l}
              type="button"
              role="menuitem"
              className={cls}
              onClick={() => {
                pop.current?.hidePopover();
                onSelect?.();
              }}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </>
  );
}
