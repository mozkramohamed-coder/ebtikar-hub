import { Skeleton, SkeletonChips, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonChips n={3} />
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="card p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="mt-2 h-4 w-1/3" />
            <Skeleton className="mt-6 h-2 w-full" />
            <Skeleton className="mt-6 h-9 w-24" />
            <Skeleton className="mt-6 h-6 w-full" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
