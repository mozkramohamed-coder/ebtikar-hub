import { SkeletonPage, SkeletonRows, SkeletonStats } from "@/components/skeleton";
import { SkeletonBar } from "@/components/money/skeletons";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <SkeletonBar actions={2} />
      <SkeletonStats />
      <SkeletonRows rows={6} className="mt-5 md:mt-6" />
    </SkeletonPage>
  );
}
