"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Sheet } from "./modal";
import { TaskForm } from "./forms/task-form";
import { PaymentForm } from "./forms/payment-form";
import { ClientForm } from "./forms/client-form";
import { AppointmentForm, ExpenseForm, PackageForm } from "./forms/misc-forms";
import type { Appointment, Client, Expense, Package, Payment, Task } from "@/lib/types";

export interface FormDefaults {
  client?: string;
  target?: string;
  amount?: number;
  date?: string;
  pkg?: string;
}
export type FormReq =
  | { kind: "task"; item?: Task; copy?: boolean; defaults?: FormDefaults }
  | { kind: "payment"; item?: Payment; itemTitle?: string; defaults?: FormDefaults }
  | { kind: "client"; item?: Client; defaults?: FormDefaults }
  | { kind: "package"; item?: Package; defaults?: FormDefaults }
  | { kind: "expense"; item?: Expense; defaults?: FormDefaults }
  | { kind: "appointment"; item?: Appointment; defaults?: FormDefaults };
export type FormKind = FormReq["kind"];

const TITLES: Record<FormKind, [string, string]> = {
  task: ["مهمة جديدة", "تعديل المهمة"],
  payment: ["تسجيل دفعة", "تعديل الدفعة"],
  client: ["عميل جديد", "تعديل بيانات العميل"],
  package: ["باقة جديدة", "تعديل الباقة"],
  expense: ["مصروف جديد", "تعديل المصروف"],
  appointment: ["موعد جديد", "تعديل الموعد"],
};

let cur: { n: number; req: FormReq } | null = null;
let n = 0;
const subs = new Set<() => void>();
const set = (v: typeof cur) => {
  cur = v;
  subs.forEach((f) => f());
};

/** يفتح نموذج الإضافة أو التعديل من أي مكان. نافذة واحدة للتطبيق كله بدل نافذة لكل صف. */
export const openForm = (req: FormReq) => set({ n: ++n, req });

export function FormHost() {
  const c = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => cur,
    () => null,
  );
  if (!c) return null;
  const { req } = c;
  const editing = !!req.item && !(req.kind === "task" && req.copy);
  return (
    <Sheet key={c.n} open title={TITLES[req.kind][editing ? 1 : 0]} onClosed={() => cur?.n === c.n && set(null)}>
      {(close) => {
        switch (req.kind) {
          case "task":
            return <TaskForm task={req.item} copy={req.copy} defaults={req.defaults} onDone={close} />;
          case "payment":
            return <PaymentForm payment={req.item} itemTitle={req.itemTitle} defaults={req.defaults} onDone={close} />;
          case "client":
            return <ClientForm client={req.item} onDone={close} />;
          case "package":
            return <PackageForm pkg={req.item} defaultClient={req.defaults?.client} onDone={close} />;
          case "expense":
            return <ExpenseForm expense={req.item} onDone={close} />;
          case "appointment":
            return <AppointmentForm appt={req.item} defaults={req.defaults} onDone={close} />;
        }
      }}
    </Sheet>
  );
}

/** يفتح النموذج عند الدخول برابط فيه ?new=1 (اختصارات التطبيق) ثم ينظّف الرابط */
export function AutoOpen({ kind }: { kind: FormKind }) {
  useEffect(() => {
    openForm({ kind });
    const u = new URL(window.location.href);
    u.searchParams.delete("new");
    window.history.replaceState(null, "", u);
  }, [kind]);
  return null;
}
