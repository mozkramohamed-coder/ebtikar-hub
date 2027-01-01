"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { moveTasks, moveTasksBack } from "@/app/bulk-actions";
import { count, countObj } from "@/lib/plural";
import type { Pickable } from "@/lib/task-groups";
import { useApp } from "../app-context";
import { toast } from "../toast";

/** نقل المهام المحددة إلى عميل آخر: لمهام سُجّلت أو رُفعت لعميل غير عميلها */
export function TransferForm({ picked, onMoved, onDone }: { picked: Pickable[]; onMoved: () => void; onDone: () => void }) {
  const { clients } = useApp();
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const from = new Set(picked.map((i) => i.client));
  const names = clients.filter((c) => from.has(c.id)).map((c) => c.name);
  const inPkg = picked.filter((i) => i.pkg).length;

  const submit = () => {
    if (busy) return;
    if (!to) return setError("اختر العميل");
    start(async () => {
      const r = await moveTasks(picked.map((i) => i.id), to).catch(() => null);
      if (!r) return setError("تعذّر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.");
      if (r.error) return setError(r.error);
      const { undo } = r;
      toast(`نُقلت ${count(undo.length, "task")} إلى ${clients.find((c) => c.id === to)?.name}`, "ok", {
        label: "تراجع",
        ms: 12000,
        run: async () => {
          const e = await moveTasksBack(undo).catch(() => "تعذّر الاتصال. لم يتم التراجع.");
          toast(e ?? "عادت المهام إلى عميلها", e ? "bad" : "ok");
        },
      });
      onMoved();
      onDone();
    });
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="text-sm leading-7 text-ink-2">
        <b className="text-ink">{count(picked.length, "task")}</b> من {names.slice(0, 3).join("، ")}
        {names.length > 3 && " وغيرهم"}. تنتقل بمواعيدها وأسعارها وموظفيها كما هي.
      </p>
      <div>
        <label htmlFor="transfer-to" className="mb-1.5 block text-sm font-semibold">
          نقل إلى
        </label>
        <select id="transfer-to" autoFocus value={to} aria-invalid={!!error || undefined} aria-describedby={error ? "transfer-error" : undefined} className="field-input" onChange={(e) => (setTo(e.target.value), setError(""))}>
          <option value="">اختر العميل</option>
          {clients
            .filter((c) => !c.hidden && !(from.size === 1 && from.has(c.id)))
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        {error && (
          <p id="transfer-error" role="alert" className="mt-1.5 text-[13px] font-medium text-bad-ink">
            {error}
          </p>
        )}
      </div>
      {inPkg > 0 && <p className="rounded-xl bg-warn-bg px-3.5 py-3 text-sm leading-6 text-warn-ink">{inPkg === 1 ? "مهمة واحدة منها ضمن باقة، فتخرج" : `${count(inPkg, "task")} منها ضمن باقة، فتخرج`} من الباقة وتصبح بلا سعر.</p>}
      <p className="text-[13px] leading-6 text-ink-3">الدفعات المسجلة لا تنتقل، وتبقى في حساب العميل الذي دفعها.</p>
      <div className="sheet-footer">
        <button type="submit" className="btn btn-primary w-full" disabled={busy} aria-busy={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} نقل {countObj(picked.length, "task")}
        </button>
      </div>
    </form>
  );
}
