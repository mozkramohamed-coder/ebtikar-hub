import { SkeletonChips, SkeletonPage, SkeletonRows, SkeletonStats } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonStats />
      <div className="mt-6">
        <SkeletonChips n={2} />
      </div>
      <SkeletonRows rows={7} />
    </SkeletonPage>
  );
}
