import { Skeleton, SkeletonPage } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <div className="grid gap-5 lg:max-w-3xl">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-4 p-6">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-2/3" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  );
}
