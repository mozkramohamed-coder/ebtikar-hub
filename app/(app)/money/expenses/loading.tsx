import { SkeletonPage, SkeletonRows, SkeletonStats } from "@/components/skeleton";
import { SkeletonBar } from "@/components/money/skeletons";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <SkeletonBar />
      <SkeletonStats />
      <div className="mt-6 grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <SkeletonRows rows={6} />
        <SkeletonRows rows={3} className="max-xl:order-first" />
      </div>
    </SkeletonPage>
  );
}
