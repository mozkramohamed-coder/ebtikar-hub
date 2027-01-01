"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fmtMonth } from "@/lib/format";
import { Sheet } from "./modal";
import { AssignPanel } from "./forms/assign-form";
import { CredsPanel, InvitedPanel, MemberForm } from "./forms/member-form";
import { TaskForm } from "./forms/task-form";
import { TransferForm } from "./forms/transfer-form";
import { PaymentForm } from "./forms/payment-form";
import { ClientForm } from "./forms/client-form";
import { LogosForm } from "./forms/logos-form";
import { AppointmentForm, ExpenseForm, PackageForm } from "./forms/misc-forms";
import { BalancesForm, EntryForm, MoveForm, SalaryForm, StaffForm } from "./forms/money-forms";
import type { PayrollRow } from "@/lib/accounts";
import type { Creds } from "@/app/team-actions";
import type { Pickable } from "@/lib/task-groups";
import type { Appointment, CashMove, Client, EntryKind, Expense, Member, Method, MoveKind, Package, Payment, Payslip, Staff, StaffEntry, Task } from "@/lib/types";

export interface FormDefaults {
  client?: string;
  target?: string;
  amount?: number;
  date?: string;
  pkg?: string;
  /** فاتورة مؤجلة تُدفع الآن */
  pay?: boolean;
  staff?: string;
  member?: string;
  entry?: EntryKind;
  month?: string;
  request?: string;
  move?: MoveKind;
  /** الحقل الذي يبدأ عنده المؤشر */
  focus?: "due_date";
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
  | { kind: "staff"; item?: Staff; defaults?: FormDefaults }
  | { kind: "entry"; item?: StaffEntry; defaults?: FormDefaults }
  | { kind: "move"; item?: CashMove; defaults?: FormDefaults }
  | { kind: "salary"; item?: Payslip; row: PayrollRow }
  | { kind: "balances"; item?: undefined; now: Record<Method, number> }
  | { kind: "creds"; item?: undefined; creds: Creds }
  | { kind: "invited"; item?: undefined; who: { name: string; email: string } }
  | { kind: "transfer"; item?: undefined; picked: Pickable[]; onMoved: () => void }
  | { kind: "assign"; item: Task };
export type FormKind = FormReq["kind"];
/** النماذج التي تُفتح فارغة من أي زر إضافة */
export type AddKind = Exclude<FormKind, "assign" | "creds" | "invited" | "salary" | "balances" | "transfer">;

const TITLES: Record<FormKind, [string, string]> = {
  task: ["مهمة جديدة", "تعديل المهمة"],
  payment: ["تسجيل دفعة", "تعديل الدفعة"],
  client: ["عميل جديد", "تعديل بيانات العميل"],
  package: ["باقة جديدة", "تعديل الباقة"],
  expense: ["مصروف جديد", "تعديل المصروف"],
  appointment: ["موعد جديد", "تعديل الموعد"],
  member: ["إضافة موظف", "بيانات الموظف"],
  logos: ["شعارات العملاء", ""],
  staff: ["إضافة إلى المرتبات", "بيانات المرتب"],
  entry: ["سلفة أو مكافأة أو خصم", "تعديل الحركة"],
  move: ["حركة مال", "تعديل الحركة"],
  salary: ["صرف المرتب", "تعديل المرتب"],
  balances: ["ما معك الآن", ""],
  creds: ["بيانات الدخول", ""],
  invited: ["أُرسلت الدعوة", ""],
  transfer: ["نقل إلى عميل آخر", ""],
  assign: ["إسناد المهمة", "متابعة التنفيذ"],
};

/** المرتب يُعنون باسم صاحبه وشهره، فلا يُصرف لغير المقصود */
const titleOf = (req: FormReq, editing: boolean) => (req.kind === "salary" ? `${editing ? "تعديل مرتب" : "مرتب"} ${req.row.staff.name} عن ${fmtMonth(req.row.month)}` : TITLES[req.kind][editing ? 1 : 0]);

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
    <Sheet key={c.n} open title={titleOf(req, editing)} onClosed={() => cur?.n === c.n && set(null)}>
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
            return <ExpenseForm expense={req.item} pay={req.defaults?.pay} onDone={close} />;
          case "appointment":
            return <AppointmentForm appt={req.item} defaults={req.defaults} onDone={close} />;
          case "member":
            return <MemberForm member={req.item} onDone={close} />;
          case "logos":
            return <LogosForm onDone={close} />;
          case "staff":
            return <StaffForm staff={req.item} defaults={req.defaults} onDone={close} />;
          case "entry":
            return <EntryForm entry={req.item} defaults={req.defaults} onDone={close} />;
          case "move":
            return <MoveForm move={req.item} defaults={req.defaults} onDone={close} />;
          case "salary":
            return <SalaryForm row={req.row} slip={req.item} onDone={close} />;
          case "balances":
            return <BalancesForm now={req.now} onDone={close} />;
          case "creds":
            return <CredsPanel creds={req.creds} onDone={close} />;
          case "invited":
            return <InvitedPanel who={req.who} onDone={close} />;
          case "transfer":
            return <TransferForm picked={req.picked} onMoved={req.onMoved} onDone={close} />;
          case "assign":
            return <AssignPanel task={req.item} onDone={close} />;
        }
      }}
    </Sheet>
  );
}

/** يفتح النموذج عند الدخول برابط فيه ?new=1 (اختصارات التطبيق) ثم ينظّف الرابط */
export function AutoOpen({ kind }: { kind: AddKind }) {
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
