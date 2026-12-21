"use client";

import { useOptimistic, useTransition } from "react";
import { Check, Clock3 } from "lucide-react";
import { setPackageStatus } from "@/app/actions";
import { Menu } from "./menu";
import { toast } from "./toast";

export function PackageToggle({ id, done }: { id: string; done: boolean }) {
  const [pending, start] = useTransition();
  const [on, set] = useOptimistic(done);
  const change = (v: boolean) =>
    v !== on &&
    start(async () => {
      set(v);
      const e = await setPackageStatus(id, v).catch(() => "تعذّر الاتصال. لم تتغير الباقة.");
      toast(e ?? (v ? "انتهت الباقة" : "عادت الباقة جارية"), e ? "bad" : "ok");
    });
  const Icon = on ? Check : Clock3;
  return (
    <Menu
      label={`حالة الباقة: ${on ? "منتهية" : "جارية"}. اضغط للتغيير`}
      disabled={pending}
      className={`badge h-8 px-3 transition-[background-color,color,box-shadow,scale] hover:ring-2 hover:ring-b-200 active:scale-95 ${on ? "bg-ok-bg text-ok-ink" : "bg-b-50 text-b-700"}`}
      items={[
        { label: "جارية", icon: Clock3, active: !on, onSelect: () => change(false) },
        { label: "منتهية", icon: Check, active: on, onSelect: () => change(true) },
      ]}
    >
      <Icon key={String(on)} className="size-3.5 animate-pop" aria-hidden />
      {on ? "منتهية" : "جارية"}
    </Menu>
  );
}
