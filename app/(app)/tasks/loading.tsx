import { Skeleton, SkeletonChips, SkeletonPage, SkeletonTasks } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="flex gap-2">
        <Skeleton className="h-11 w-full md:w-80" rounded="rounded-xl" />
        <Skeleton className="h-11 w-11 shrink-0 md:hidden" rounded="rounded-xl" />
        <Skeleton className="my-1 h-9 w-40 max-md:hidden" rounded="rounded-full" />
        <Skeleton className="my-1 h-9 w-36 max-md:hidden" rounded="rounded-full" />
      </div>
      <div className="mt-3 mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 *:!mb-0 md:mb-6">
        <SkeletonChips n={5} />
        <Skeleton className="ms-auto h-[46px] w-full md:w-80" rounded="rounded-xl" />
      </div>
      <div className="space-y-6 md:space-y-7">
        <SkeletonTasks rows={2} />
        <SkeletonTasks rows={5} />
      </div>
    </SkeletonPage>
  );
}
