import { Skeleton, SkeletonPage, SkeletonStats, SkeletonTasks } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonStats />
      <div className="mt-5 grid items-start gap-5 md:mt-6 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <SkeletonTasks rows={5} head={false} />
        <div className="space-y-6">
          <div className="card p-5">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="mt-4 h-11 w-full" rounded="rounded-xl" />
          </div>
          <div className="card p-5">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="mt-4 h-9 w-full" />
            <Skeleton className="mt-3 h-9 w-full" />
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
