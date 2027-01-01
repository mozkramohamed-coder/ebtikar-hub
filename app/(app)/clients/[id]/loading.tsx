import { Skeleton, SkeletonRows, SkeletonStats } from "@/components/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="جارٍ التحميل">
      <Skeleton className="mb-4 h-5 w-20" />
      <div className="card mb-3 flex md:mb-4 items-center gap-4 p-5">
        <Skeleton className="size-14" rounded="rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-2 h-4 w-64 max-w-full" />
        </div>
      </div>
      <Skeleton className="mb-3 h-11 w-full md:mb-4 md:max-w-lg" rounded="rounded-xl" />
      <SkeletonStats />
      <div className="mt-6 grid gap-6 items-start xl:grid-cols-[minmax(0,1fr)_380px]">
        <SkeletonRows rows={6} />
        <SkeletonRows rows={4} />
      </div>
    </div>
  );
}
