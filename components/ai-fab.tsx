"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mark } from "./ui";

/** زر المساعد العائم (للشاشات الكبيرة). يختفي داخل صفحة المساعد نفسها. */
export function AiFab() {
  if (usePathname().startsWith("/assistant")) return null;
  return (
    <Link
      href="/assistant"
      className="no-print fixed bottom-6 end-6 z-30 hidden h-[52px] items-center gap-3 rounded-full bg-navy pe-5 ps-2 text-[15px] font-bold text-white shadow-[var(--shadow-pop)] transition hover:-translate-y-0.5 lg:flex"
    >
      <span className="grid size-9 place-items-center rounded-full bg-b-600">
        <Mark white className="size-6" />
      </span>
      اسأل المساعد
    </Link>
  );
}
