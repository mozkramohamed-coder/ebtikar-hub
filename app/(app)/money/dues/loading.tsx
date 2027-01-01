import { SkeletonChips, SkeletonPage, SkeletonRows, SkeletonStats } from "@/components/skeleton";
import { SkeletonBar } from "@/components/money/skeletons";

export default function Loading() {
  return (
    <SkeletonPage title={false}>
      <SkeletonBar actions={2} />
      <SkeletonStats />
      <div className="mt-6">
        <SkeletonChips n={2} />
      </div>
      <SkeletonRows rows={7} />
    </SkeletonPage>
  );
}
