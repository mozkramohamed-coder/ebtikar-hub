import { Skeleton, SkeletonPage, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <Skeleton className="mb-4 h-12 w-full sm:w-80" rounded="rounded-xl" />
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <Skeleton className="h-[420px] w-full" rounded="rounded-2xl" />
        <SkeletonRows rows={5} />
      </div>
    </SkeletonPage>
  );
}
