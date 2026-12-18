import { SkeletonPage, SkeletonRows } from "@/components/skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkeletonRows rows={8} />
    </SkeletonPage>
  );
}
