/** عنصر هيكلي واحد يُعاد استخدامه؛ نفس مقاسات المحتوى النهائي حتى لا تقفز الصفحة */
export function Skeleton({ className = "h-4 w-full", rounded = "rounded-lg" }: { className?: string; rounded?: string }) {
  return <span aria-hidden className={`skeleton block ${rounded} ${className}`} />;
}

export function SkeletonPage({ children, title = true }: { children: React.ReactNode; title?: boolean }) {
  return (
    <div role="status" aria-label="جارٍ التحميل" aria-busy="true">
      {title && (
        <div className="mb-5 flex flex-wrap items-end md:mb-6 justify-between gap-4">
          <div>
            <Skeleton className="h-8 w-48 md:h-9" />
            <Skeleton className="mt-2 h-5 w-72 max-w-full" />
          </div>
          <Skeleton className="h-11 w-full sm:w-36" rounded="rounded-xl" />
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
        <div key={i} className="card p-3.5 md:p-5">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-8 md:size-9" />
            <Skeleton className="h-4 w-20" />
          </div>
          <Skeleton className="mt-3 h-8 w-28 max-w-full" />
          <Skeleton className="mt-1.5 h-4 w-24 max-w-full" />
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

/** صفوف المهام بنفس ارتفاع الصف الحقيقي وأعمدته */
export function SkeletonTasks({ rows = 3, head = true, className = "" }: { rows?: number; head?: boolean; className?: string }) {
  return (
    <div className={className}>
      {head && (
        <div className="mb-2 flex h-10 items-center px-1">
          <Skeleton className="h-5 w-28" />
        </div>
      )}
      <div className="card divide-y divide-line">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-[60px] items-center gap-3 px-4 md:gap-4 md:px-5">
            <Skeleton className="size-6 shrink-0" rounded="rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
            <Skeleton className="h-4 w-32 max-md:hidden" />
            <Skeleton className="h-4 w-20 max-md:hidden" />
            <Skeleton className="h-7 w-24 max-sm:hidden" rounded="rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonChips({ n = 5 }: { n?: number }) {
  return (
    <div className="mb-5 flex gap-2 overflow-hidden">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-9 w-24 shrink-0" rounded="rounded-full" />
      ))}
    </div>
  );
}
