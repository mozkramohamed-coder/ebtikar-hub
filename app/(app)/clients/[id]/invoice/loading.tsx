import { Skeleton, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <Skeleton className="mx-auto h-[520px] w-full max-w-[800px]" rounded="rounded-2xl" />
    </SkeletonPage>
  );
}
