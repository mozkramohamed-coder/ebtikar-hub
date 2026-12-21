import Link from "next/link";
import { Logo } from "@/components/ui";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-8 sm:py-12">
      <Link href="/" aria-label="الرئيسية" className="inline-block">
        <Logo className="h-9 w-auto" />
      </Link>
      <main className="mt-8 leading-8 text-ink-2 animate-rise [&_h1]:mb-2 [&_h1]:text-[28px] [&_h1]:font-bold [&_h1]:text-ink [&_h2]:mb-1 [&_h2]:mt-7 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">{children}</main>
      <p className="mt-10 border-t border-line pt-5 text-sm">
        <Link href="/terms" className="link">
          شروط الاستخدام
        </Link>
        <span className="mx-3 text-line-2">|</span>
        <Link href="/privacy" className="link">
          سياسة الخصوصية
        </Link>
      </p>
    </div>
  );
}
