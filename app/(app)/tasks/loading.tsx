import { Skeleton, SkeletonChips, SkeletonPage, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="mb-4 flex gap-3">
        <Skeleton className="h-11 w-full sm:w-72" rounded="rounded-xl" />
        <Skeleton className="ms-auto h-11 w-40" rounded="rounded-xl" />
      </div>
      <SkeletonChips n={6} />
      <SkeletonRows rows={4} className="mb-5" />
      <SkeletonRows rows={3} />
    </SkeletonPage>
  );
}
