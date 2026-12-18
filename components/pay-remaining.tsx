"use client";

import { useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { payRemaining } from "@/app/actions";
import { toast } from "./toast";

/** يسجّل المتبقي كاملًا كدفعة نقدية بضغطة؛ الزر يتعطل أثناء الإرسال لمنع التكرار */
export function PayRemaining({ clientId, itemKey, label = "تم الدفع" }: { clientId: string; itemKey: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      className="btn btn-soft btn-sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const e = await payRemaining(clientId, itemKey);
          toast(e ?? "تم تسجيل الدفعة", e ? "bad" : "ok");
        })
      }
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} {label}
    </button>
  );
}
