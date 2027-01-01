import Link from "next/link";
import type { ReactNode } from "react";
import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { fmtNum } from "@/lib/format";
import { logoUrl } from "@/lib/logo";

export function Logo({ white = false, className = "h-9 w-auto" }: { white?: boolean; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={white ? "/brand/ebtikar-logo-white.svg" : "/brand/ebtikar-logo.svg"} alt="ابتكار Ebtikar" width={500} height={171} className={className} />;
}

export function Mark({ className = "size-8", white = false }: { className?: string; white?: boolean }) {
  return (
    <svg viewBox="-120 -80 1500 1000" className={className} aria-hidden>
      <path fill={white ? "#fff" : "#5146E1"} d="M0 632 A630 630 0 0 1 1260 632 L1050 632 A420 420 0 0 0 210 632 Z" />
      <path fill={white ? "#fff" : "#62E98A"} d="M639 277 L840 638 L639 530 L440 636 Z" />
    </svg>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-4 md:mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-ink md:text-[28px] md:leading-10">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[15px] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex w-full flex-wrap items-center gap-2 *:flex-1 max-sm:[&_.btn]:px-3 max-sm:[&>form>.btn]:w-full sm:w-auto sm:*:flex-none">{actions}</div>}
    </div>
  );
}

export function Section({ title, hint, action, children, className = "", flush = false, id }: { title?: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean; id?: string }) {
  return (
    <section id={id} className={`card min-w-0 ${flush ? "overflow-hidden" : "p-4 md:p-5"} ${className}`}>
      {(title || action) && (
        <div className={`flex min-h-9 break-after-avoid items-center justify-between gap-3 ${flush ? "border-b border-line px-4 py-3 md:px-5" : "mb-4"}`}>
          <div className="min-w-0">
            {title && <h2 className="text-[17px] font-bold md:text-lg">{title}</h2>}
            {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
          </div>
          {action && <div className="no-print shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** تغيّر عن الفترة السابقة: السهم والنسبة معًا، فلا يعتمد المعنى على اللون وحده */
export function Delta({ now, before, goodUp = true, note }: { now: number; before: number; goodUp?: boolean; note: string }) {
  if (!before) return <span>{now ? "لا بيانات سابقة للمقارنة" : "لا حركة بعد"}</span>;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  if (pct === 0) return <span>بلا تغيير {note}</span>;
  const up = pct > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span>
      <span className={`inline-flex items-center gap-1 font-semibold ${up === goodUp ? "text-ok-ink" : "text-bad-ink"}`}>
        <Icon className="size-3.5" aria-hidden />
        <span className="num">{fmtNum(Math.abs(pct))}٪</span>
        <span className="sr-only">{up ? "ارتفاع" : "انخفاض"}</span>
      </span>{" "}
      {note}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "b",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "b" | "ok" | "warn" | "bad" | "navy";
  href?: string;
}) {
  const tones = {
    b: "bg-b-50 text-b-700",
    ok: "bg-ok-bg text-ok-ink",
    warn: "bg-warn-bg text-warn-ink",
    bad: "bg-bad-bg text-bad-ink",
    navy: "bg-navy text-spark",
  };
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        {Icon && (
          <span className={`grid size-8 shrink-0 place-items-center rounded-lg md:size-9 ${tones[tone]}`}>
            <Icon className="size-4 md:size-[18px]" aria-hidden />
          </span>
        )}
        <span className="text-[13px] leading-5 text-ink-2 md:text-sm">{label}</span>
      </span>
      <span className="num mt-3 block text-[21px] font-bold leading-8 text-ink sm:whitespace-nowrap md:text-[26px] print:text-lg">{value}</span>
      {hint && <span className="mt-0.5 block text-xs leading-5 text-ink-3 md:text-[13px]">{hint}</span>}
    </>
  );
  const cls = "card block h-full min-w-0 p-3.5 md:p-5 print:p-3";
  return href ? (
    <Link href={href} className={`${cls} card-link`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export const Stats = ({ children }: { children: ReactNode }) => <div className="stagger grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4 print:grid-cols-4 print:gap-2">{children}</div>;

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`badge ${className}`}>{children}</span>;
}

export function Empty({ icon: Icon, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center animate-rise">
      {Icon && (
        <span className="mb-4 grid size-16 place-items-center rounded-2xl bg-b-50 text-b-600">
          <Icon className="size-7" aria-hidden />
        </span>
      )}
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm leading-7 text-ink-2">{text}</p>}
      {action && <div className="mt-5 max-w-full">{action}</div>}
    </div>
  );
}

export function Avatar({ name, className = "size-9" }: { name: string; className?: string }) {
  const hues = ["bg-b-100 text-b-800", "bg-ok-bg text-ok-ink", "bg-warn-bg text-warn-ink", "bg-b-600 text-white", "bg-navy text-spark"];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-sm font-bold ${hues[h % hues.length]} ${className}`} aria-hidden>
      {name.trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

/** شعار العميل إن وُجد، وإلا الحرف الأول من اسمه. المقاس محجوز فلا تقفز الصفحة عند التحميل. */
export function ClientAvatar({ name, logo, className = "size-9", eager = false }: { name: string; logo?: string | null; className?: string; eager?: boolean }) {
  const src = logoUrl(logo);
  if (!src) return <Avatar name={name} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={56} height={56} loading={eager ? "eager" : "lazy"} decoding="async" className={`shrink-0 rounded-xl border border-line bg-white object-contain p-1 ${className}`} />
  );
}

export function Progress({ value, tone = "bg-b-600" }: { value: number; tone?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`grow-x h-full rounded-full ${tone} transition-[width] duration-700`} style={{ width: `${v}%` }} />
    </div>
  );
}
