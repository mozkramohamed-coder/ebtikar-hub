"use client";

import { Trash2 } from "lucide-react";
import { deleteAppointment, deleteExpense, deletePackage, deletePayment, deleteTask } from "@/app/actions";
import { deleteEntry, deleteMove } from "@/app/money-actions";
import { confirm } from "./modal";
import { toast } from "./toast";

const FNS = { payment: deletePayment, expense: deleteExpense, package: deletePackage, appointment: deleteAppointment, task: deleteTask, entry: deleteEntry, move: deleteMove };
export type DeleteKind = keyof typeof FNS;

/** يسأل، ثم يطوي الصف فورًا ويحذف؛ وإن فشل الحذف يعود الصف مع رسالة */
export async function removeRow(kind: DeleteKind, id: string, q: { title: string; text: string }) {
  if (!(await confirm(q))) return;
  const row = document.querySelector<HTMLElement>(`[data-row="${id}"]`);
  row?.setAttribute("data-leaving", "true");
  const e = await FNS[kind](id).catch(() => "تعذّر الاتصال. لم يُحذف شيء.");
  if (e) row?.removeAttribute("data-leaving");
  toast(e ?? "تم الحذف", e ? "bad" : "ok");
}

export function DeleteButton({ kind, id, title, text }: { kind: DeleteKind; id: string; title: string; text: string }) {
  return (
    <button type="button" onClick={() => removeRow(kind, id, { title, text })} className="icon-btn hover:!bg-bad-bg hover:!text-bad-ink" aria-label={title.replace("؟", "")} title="حذف">
      <Trash2 className="size-4" />
    </button>
  );
}
