import { Skeleton, SkeletonPage, SkeletonStats } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="card mb-5 space-y-3 p-3 md:mb-6 md:p-4">
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-24 shrink-0" rounded="rounded-full" />
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-11 w-full sm:w-64" rounded="rounded-xl" />
          <Skeleton className="h-[46px] w-full sm:w-48" rounded="rounded-xl" />
        </div>
      </div>
      <SkeletonStats />
      <div className="mt-5 md:mt-6">
        <SkeletonStats />
      </div>
      <Skeleton className="mt-5 h-[340px] md:mt-6 w-full" rounded="rounded-2xl" />
    </SkeletonPage>
  );
}
