import { SkeletonPage, SkeletonRows, SkeletonStats } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonStats />
      <SkeletonRows rows={6} className="mt-6" />
    </SkeletonPage>
  );
}
