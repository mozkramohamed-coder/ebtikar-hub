import { Skeleton } from "../skeleton";

/** مكان شريط القسم (المسافات نفسها) حتى لا تقفز الصفحة */
export const SkeletonBar = ({ actions = 1 }: { actions?: number }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 md:mb-5">
    <Skeleton className="h-6 w-60 max-w-full" />
    <div className="flex w-full gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
      {Array.from({ length: actions }, (_, i) => (
        <Skeleton key={i} className="h-11 w-36" rounded="rounded-xl" />
      ))}
    </div>
  </div>
);
