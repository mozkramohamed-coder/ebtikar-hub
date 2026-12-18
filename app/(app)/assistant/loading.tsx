import { Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="جارٍ التحميل" className="mx-auto flex max-w-3xl flex-col gap-4 py-6">
      <Skeleton className="mx-auto size-14" rounded="rounded-2xl" />
      <Skeleton className="mx-auto h-7 w-56" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 w-full" rounded="rounded-xl" />
        ))}
      </div>
    </div>
  );
}
