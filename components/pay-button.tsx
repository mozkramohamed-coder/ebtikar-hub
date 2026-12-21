"use client";

import { HandCoins } from "lucide-react";
import { openForm } from "./form-host";

/** يفتح نموذج الدفعة جاهزًا بالعميل والبند والمبلغ المتبقي؛ يبقى تأكيد الطريقة والتاريخ */
export function PayButton({ client, target, amount, label = "تسجيل الدفع", className = "btn btn-soft btn-sm" }: { client: string; target: string; amount: number; label?: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => openForm({ kind: "payment", defaults: { client, target, amount } })}>
      <HandCoins className="size-4" aria-hidden /> {label}
    </button>
  );
}
