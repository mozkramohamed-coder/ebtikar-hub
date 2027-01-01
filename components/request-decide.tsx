"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { decideRequest } from "@/app/team-actions";
import { toast } from "./toast";

/** رد المدير: موافقة أو رفض، مع كلمة اختيارية */
export function RequestDecide({ id, name }: { id: string; name: string }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState<"" | "yes" | "no">("");
  const go = async (yes: boolean) => {
    if (busy) return;
    setBusy(yes ? "yes" : "no");
    const e = await decideRequest(id, yes, reply).catch(() => "تعذّر الاتصال. لم يُرسل الرد.");
    setBusy("");
    toast(e ?? (yes ? `وافقت على الطلب، وسيصل إشعار إلى ${name}` : `رُفض الطلب، وسيصل إشعار إلى ${name}`), e ? "bad" : "ok");
  };
  return (
    <div className="border-t border-line pt-3">
      <label htmlFor={`reply-${id}`} className="mb-1.5 block text-sm font-semibold">
        رد <span className="font-normal text-ink-3">(اختياري)</span>
      </label>
      <textarea id={`reply-${id}`} rows={2} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} className="field-input h-auto py-2.5 leading-7" />
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void go(true)}>
          {busy === "yes" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-[18px]" aria-hidden />} موافقة
        </button>
        <button type="button" className="btn btn-danger-ghost border border-line-2" disabled={!!busy} onClick={() => void go(false)}>
          {busy === "no" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <X className="size-[18px]" aria-hidden />} رفض
        </button>
      </div>
    </div>
  );
}
