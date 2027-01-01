"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Sheet } from "./modal";
import { AssignPanel } from "./forms/assign-form";
import { CredsPanel, MemberForm } from "./forms/member-form";
import { TaskForm } from "./forms/task-form";
import { PaymentForm } from "./forms/payment-form";
import { ClientForm } from "./forms/client-form";
import { LogosForm } from "./forms/logos-form";
import { AppointmentForm, ExpenseForm, PackageForm } from "./forms/misc-forms";
import type { Creds } from "@/app/team-actions";
import type { Appointment, Client, Expense, Member, Package, Payment, Task } from "@/lib/types";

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
  | { kind: "appointment"; item?: Appointment; defaults?: FormDefaults }
  | { kind: "member"; item?: Member; defaults?: FormDefaults }
  | { kind: "logos"; item?: undefined; defaults?: FormDefaults }
  | { kind: "creds"; item?: undefined; creds: Creds }
  | { kind: "assign"; item: Task };
export type FormKind = FormReq["kind"];

const TITLES: Record<FormKind, [string, string]> = {
  task: ["مهمة جديدة", "تعديل المهمة"],
  payment: ["تسجيل دفعة", "تعديل الدفعة"],
  client: ["عميل جديد", "تعديل بيانات العميل"],
  package: ["باقة جديدة", "تعديل الباقة"],
  expense: ["مصروف جديد", "تعديل المصروف"],
  appointment: ["موعد جديد", "تعديل الموعد"],
  member: ["إضافة موظف", "بيانات الموظف"],
  logos: ["شعارات العملاء", ""],
  creds: ["بيانات الدخول", ""],
  assign: ["إسناد المهمة", "متابعة التنفيذ"],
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
  const editing = req.kind === "assign" ? !!req.item.assignment : !!req.item && !(req.kind === "task" && req.copy);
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
          case "member":
            return <MemberForm member={req.item} onDone={close} />;
          case "logos":
            return <LogosForm onDone={close} />;
          case "creds":
            return <CredsPanel creds={req.creds} onDone={close} />;
          case "assign":
            return <AssignPanel task={req.item} onDone={close} />;
        }
      }}
    </Sheet>
  );
}

/** يفتح النموذج عند الدخول برابط فيه ?new=1 (اختصارات التطبيق) ثم ينظّف الرابط */
export function AutoOpen({ kind }: { kind: Exclude<FormKind, "assign" | "creds"> }) {
  useEffect(() => {
    openForm({ kind });
    const u = new URL(window.location.href);
    u.searchParams.delete("new");
    window.history.replaceState(null, "", u);
  }, [kind]);
  return null;
}

/** يفتح متابعة التنفيذ عند الدخول من إشعار التسليم (?work=) ثم ينظّف الرابط */
export function AutoOpenWork({ task }: { task: Task }) {
  const id = task.id;
  useEffect(() => {
    openForm({ kind: "assign", item: task });
    const u = new URL(window.location.href);
    u.searchParams.delete("work");
    window.history.replaceState(null, "", u);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}
