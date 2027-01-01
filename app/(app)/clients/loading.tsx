import { Skeleton, SkeletonChips, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="mb-5 flex flex-col gap-3 *:!mb-0 md:flex-row md:items-center">
        <Skeleton className="h-11 w-full sm:w-80" rounded="rounded-xl" />
        <SkeletonChips n={4} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-12" rounded="rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-1/2" />
              </div>
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="mt-1.5 h-6 w-28" />
            </div>
            <Skeleton className="mt-3 h-[84px] w-full" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
