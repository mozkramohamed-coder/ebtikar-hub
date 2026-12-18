"use client";

import { Trash2 } from "lucide-react";
import { deleteAppointment, deleteExpense, deletePackage, deletePayment } from "@/app/actions";
import { Confirm } from "./modal";
import { toast } from "./toast";

const FNS = { payment: deletePayment, expense: deleteExpense, package: deletePackage, appointment: deleteAppointment };

export function DeleteButton({ kind, id, title, text }: { kind: keyof typeof FNS; id: string; title: string; text: string }) {
  return (
    <Confirm
      title={title}
      text={text}
      onConfirm={async () => {
        const e = await FNS[kind](id);
        toast(e ?? "تم الحذف", e ? "bad" : "ok");
      }}
      trigger={(open) => (
        <button onClick={open} className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink" aria-label={title}>
          <Trash2 className="size-4" />
        </button>
      )}
    />
  );
}
