import { Skeleton, SkeletonPage, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-2 h-5 w-52" />
      <Skeleton className="mb-5 mt-5 h-9 w-48" rounded="rounded-full" />
      <SkeletonRows rows={4} />
    </SkeletonPage>
  );
}
