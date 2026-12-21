import { Skeleton, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="grid gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card p-3 md:p-5">
          <Skeleton className="mb-6 h-7 w-40" />
          <div className="grid grid-cols-7 gap-1 md:gap-1.5">
            {Array.from({ length: 35 }, (_, i) => (
              <Skeleton key={i} className="aspect-square md:aspect-auto md:h-[104px]" rounded="rounded-xl" />
            ))}
          </div>
        </div>
        <div className="card h-56 p-5">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="mt-6 h-12 w-full" />
        </div>
      </div>
    </SkeletonPage>
  );
}
