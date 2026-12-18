"use client";

import { Plus } from "lucide-react";
import { Drawer } from "./modal";
import { TaskForm, type Opt } from "./forms/task-form";
import { PaymentForm, type DueOpt } from "./forms/payment-form";
import { ClientForm } from "./forms/client-form";
import { AppointmentForm, ExpenseForm, PackageForm } from "./forms/misc-forms";

type Kind = "task" | "payment" | "client" | "package" | "expense" | "appointment";

const TITLES: Record<Kind, [string, string]> = {
  task: ["مهمة جديدة", "مهمة جديدة"],
  payment: ["تسجيل دفعة", "تسجيل دفعة"],
  client: ["عميل جديد", "إضافة عميل"],
  package: ["باقة جديدة", "باقة جديدة"],
  expense: ["مصروف جديد", "إضافة مصروف"],
  appointment: ["موعد جديد", "موعد جديد"],
};

/** زر يفتح نموذج الإضافة في نافذة جانبية */
export function AddButton({
  kind,
  label,
  variant = "btn-primary",
  autoOpen = false,
  clients = [],
  packages = [],
  types = [],
  dues = [],
  today = "",
  defaultClient,
}: {
  kind: Kind;
  label?: string;
  variant?: string;
  autoOpen?: boolean;
  clients?: Opt[];
  packages?: Opt[];
  types?: string[];
  dues?: DueOpt[];
  today?: string;
  defaultClient?: string;
}) {
  const [btn, title] = TITLES[kind];
  return (
    <Drawer
      title={title}
      openInitially={autoOpen}
      trigger={(open) => (
        <button className={`btn ${variant}`} onClick={open}>
          <Plus className="size-[18px]" aria-hidden /> {label ?? btn}
        </button>
      )}
    >
      {(close) =>
        kind === "task" ? (
          <TaskForm clients={clients} packages={packages} types={types} defaultClient={defaultClient} onDone={close} />
        ) : kind === "payment" ? (
          <PaymentForm clients={clients} dues={dues} today={today} defaultClient={defaultClient} onDone={close} />
        ) : kind === "client" ? (
          <ClientForm onDone={close} />
        ) : kind === "package" ? (
          <PackageForm clients={clients} defaultClient={defaultClient} onDone={close} />
        ) : kind === "expense" ? (
          <ExpenseForm today={today} onDone={close} />
        ) : (
          <AppointmentForm clients={clients} date={today} onDone={close} />
        )
      }
    </Drawer>
  );
}
