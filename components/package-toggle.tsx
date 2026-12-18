"use client";

import { useOptimistic, useTransition } from "react";
import { setPackageStatus } from "@/app/actions";
import { toast } from "./toast";

export function PackageToggle({ id, done }: { id: string; done: boolean }) {
  const [pending, start] = useTransition();
  const [on, set] = useOptimistic(done);
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          set(!on);
          await setPackageStatus(id, !on).catch(() => toast("تعذّر التحديث", "bad"));
        })
      }
      className={`badge cursor-pointer ${on ? "bg-ok-bg text-ok-ink" : "bg-b-50 text-b-700"}`}
      aria-label={on ? "الباقة منتهية، اضغط لإعادتها جارية" : "الباقة جارية، اضغط لإنهائها"}
    >
      {on ? "منتهية ✓" : "جارية"}
    </button>
  );
}
