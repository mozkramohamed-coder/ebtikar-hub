import { Skeleton, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <Skeleton className="h-5 w-20" />
      <Skeleton className="mt-4 h-8 w-64 max-w-full" />
      <div className="card mt-5 p-5">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="mt-4 h-20 w-full" />
      </div>
      <div className="card mt-4 p-5">
        <Skeleton className="h-28 w-full" rounded="rounded-2xl" />
        <Skeleton className="mt-4 h-11 w-full" rounded="rounded-xl" />
      </div>
    </SkeletonPage>
  );
}
