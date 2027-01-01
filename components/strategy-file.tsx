"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { strategyFileUrl } from "@/app/client-actions";
import type { DeliveryFile } from "@/lib/work";
import { toast } from "./toast";

export function StrategyDownload({ clientId, f }: { clientId: string; f: DeliveryFile }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn !text-b-700"
      aria-label={`تنزيل ${f.name}`}
      title="تنزيل"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await strategyFileUrl(clientId, f.path).catch(() => ({ error: "تعذّر الاتصال. لم يُنزَّل الملف." }));
        setBusy(false);
        if ("error" in r) toast(r.error, "bad");
        else window.location.assign(r.url);
      }}
    >
      {busy ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Download className="size-[18px]" aria-hidden />}
    </button>
  );
}
