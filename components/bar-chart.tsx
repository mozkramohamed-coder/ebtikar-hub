import { fmtNum } from "@/lib/format";

/**
 * أعمدة بلون واحد. في الواجهة العربية يبدأ الزمن من اليمين، فالأحدث على اليسار.
 * القيمة مكتوبة فوق العمود الأحدث والأعلى فقط حتى لا يزدحم الرسم.
 */
export function BarChart({ data, height = 180, unit = "ج.م" }: { data: { label: string; value: number; partial?: boolean }[]; height?: number; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const top = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  return (
    <figure>
      <div className="flex items-end gap-2 sm:gap-3" style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${fmtNum(d.value)} ${unit}`).join("، ")}>
        {data.map((d, i) => {
          const h = Math.max(d.value > 0 ? 4 : 2, (d.value / max) * (height - 28));
          const showLabel = i === data.length - 1 || i === top;
          return (
            <div key={d.label + i} className="flex h-full flex-1 flex-col items-center justify-end">
              {showLabel && d.value > 0 && <span className="num mb-1 text-xs font-bold text-ink-2">{fmtNum(d.value)}</span>}
              <div
                className={`w-full max-w-12 rounded-t-lg ${d.partial ? "bg-b-300" : i === data.length - 1 ? "bg-b-600" : "bg-b-400"}`}
                style={{ height: h }}
                title={`${d.label}: ${fmtNum(d.value)} ${unit}`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 border-t border-line pt-2 sm:gap-3">
        {data.map((d, i) => (
          <span key={i} className="flex-1 text-center text-xs text-ink-3">
            {d.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
