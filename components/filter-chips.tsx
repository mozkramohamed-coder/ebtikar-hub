import Link from "next/link";

/** شرائح تصفية تعتمد على الرابط (تعمل بدون JavaScript وتُحفظ في المفضلة) */
export function FilterChips({
  base,
  params,
  name,
  options,
  current,
}: {
  base: string;
  params: Record<string, string | undefined>;
  name: string;
  options: [string, string][];
  current: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map(([v, label]) => {
        const q = new URLSearchParams(Object.entries({ ...params, [name]: v, limit: undefined }).filter(([, x]) => x) as [string, string][]);
        return (
          <Link key={v} href={`${base}?${q.toString()}`} scroll={false} aria-current={current === v ? "true" : undefined} className="chip">
            {label}
          </Link>
        );
      })}
    </div>
  );
}

export function LoadMore({ base, params, shown, total, step = 50 }: { base: string; params: Record<string, string | undefined>; shown: number; total: number; step?: number }) {
  if (shown >= total) return null;
  const q = new URLSearchParams(Object.entries({ ...params, limit: String(shown + step) }).filter(([, x]) => x) as [string, string][]);
  return (
    <div className="border-t border-line p-3 text-center">
      <Link href={`${base}?${q.toString()}`} scroll={false} className="btn btn-secondary btn-sm">
        عرض المزيد ({new Intl.NumberFormat("ar-EG").format(total - shown)} متبقية)
      </Link>
    </div>
  );
}

export const pageLimit = (v: string | undefined, def = 50) => Math.min(2000, Math.max(def, Number(v) || def));
