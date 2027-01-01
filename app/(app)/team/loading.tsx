import { Skeleton, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <Skeleton className="mb-5 h-11 w-full md:max-w-sm" rounded="rounded-xl" />
      <div className="grid gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-11" rounded="rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="mt-1.5 h-4 w-40" />
              </div>
            </div>
            <Skeleton className="mt-4 h-12 w-full" />
            <Skeleton className="mt-3 h-10 w-full" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
