import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function Logo({ white = false, className = "h-9 w-auto" }: { white?: boolean; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={white ? "/brand/ebtikar-logo-white.svg" : "/brand/ebtikar-logo.svg"} alt="ابتكار Ebtikar" className={className} />;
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-ink md:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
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
    <div className="card flex h-full items-start gap-4 p-5 transition hover:border-[color:var(--color-b-200)]">
      {Icon && (
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm text-ink-2">{label}</p>
        <p className="num mt-1 text-[22px] font-bold leading-tight text-ink">{value}</p>
        {hint && <p className="mt-1 text-[13px] text-ink-3">{hint}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`badge ${className}`}>{children}</span>;
}

export function Empty({ icon: Icon, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid size-16 place-items-center rounded-2xl bg-b-50 text-b-600">
          <Icon className="size-7" aria-hidden />
        </span>
      )}
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm leading-7 text-ink-2">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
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

export function Progress({ value, tone = "bg-b-600" }: { value: number; tone?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${tone} transition-[width] duration-700`} style={{ width: `${v}%` }} />
    </div>
  );
}
