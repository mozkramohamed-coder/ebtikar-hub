import { Skeleton, SkeletonPage, SkeletonRows } from "@/components/skeleton";
import { SkeletonBar } from "@/components/money/skeletons";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <SkeletonBar />
      <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5 md:space-y-6">
          <div>
            <SkeletonRows rows={3} className="!rounded-b-none" />
            <Skeleton className="h-28 w-full" rounded="rounded-b-2xl" />
          </div>
          <SkeletonRows rows={5} />
        </div>
        <div className="grid gap-5 md:grid-cols-2 md:gap-6 xl:grid-cols-1">
          <SkeletonRows rows={3} />
          <SkeletonRows rows={3} />
        </div>
      </div>
    </SkeletonPage>
  );
}
