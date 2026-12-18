/** عنصر هيكلي واحد يُعاد استخدامه؛ نفس مقاسات المحتوى النهائي حتى لا تقفز الصفحة */
export function Skeleton({ className = "h-4 w-full", rounded = "rounded-lg" }: { className?: string; rounded?: string }) {
  return <span aria-hidden className={`block animate-pulse bg-surface-2 ${rounded} ${className}`} />;
}

export function SkeletonPage({ children, title = true }: { children: React.ReactNode; title?: boolean }) {
  return (
    <div role="status" aria-label="جارٍ التحميل" aria-busy="true">
      {title && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Skeleton className="h-8 w-48 md:h-9" />
            <Skeleton className="mt-2 h-5 w-72 max-w-full" />
          </div>
          <Skeleton className="h-11 w-36" rounded="rounded-xl" />
        </div>
      )}
      {children}
      <span className="sr-only">جارٍ التحميل…</span>
    </div>
  );
}

export function SkeletonStats({ n = 4 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card flex items-start gap-4 p-5">
          <Skeleton className="size-11" rounded="rounded-xl" />
          <div className="flex-1">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="mt-2 h-7 w-28" />
            <Skeleton className="mt-2 h-3.5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ rows = 6, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`card divide-y divide-line ${className}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[68px] items-center gap-3 px-4">
          <Skeleton className="size-9" rounded="rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-20" rounded="rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChips({ n = 5 }: { n?: number }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-9 w-24" rounded="rounded-full" />
      ))}
    </div>
  );
}
