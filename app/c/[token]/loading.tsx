import { Skeleton, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="min-h-dvh bg-page" role="status" aria-busy="true" aria-label="جارٍ التحميل">
      <div className="h-[116px] bg-navy" />
      <div className="mx-auto -mt-10 max-w-3xl px-4">
        <div className="card flex items-center gap-4 p-5">
          <Skeleton className="size-16" rounded="rounded-xl" />
          <div className="flex-1">
            <Skeleton className="h-7 w-44 max-w-full" />
            <Skeleton className="mt-2 h-4 w-56 max-w-full" />
          </div>
        </div>
        <SkeletonRows rows={4} className="mt-4" />
      </div>
    </div>
  );
}
