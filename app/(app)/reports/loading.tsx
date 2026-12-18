import { Skeleton, SkeletonPage, SkeletonStats } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <Skeleton className="mb-6 h-[92px] w-full" rounded="rounded-2xl" />
      <SkeletonStats />
      <div className="mt-4">
        <SkeletonStats />
      </div>
      <Skeleton className="mt-6 h-[260px] w-full" rounded="rounded-2xl" />
    </SkeletonPage>
  );
}
