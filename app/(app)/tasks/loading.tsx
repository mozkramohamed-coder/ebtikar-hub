import { Skeleton, SkeletonChips, SkeletonPage, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="mb-3 flex gap-3">
        <Skeleton className="h-11 w-full sm:w-80" rounded="rounded-xl" />
        <Skeleton className="ms-auto h-11 w-40 shrink-0" rounded="rounded-xl" />
      </div>
      <div className="*:!mb-2.5">
        <SkeletonChips n={6} />
        <SkeletonChips n={3} />
      </div>
      <span className="mb-5 block" />
      <SkeletonRows rows={4} className="mb-5" />
      <SkeletonRows rows={3} />
    </SkeletonPage>
  );
}
