"use client";

import { Images, Pencil, Plus } from "lucide-react";
import { openForm, type FormDefaults, type FormKind, type FormReq } from "./form-host";

type AddKind = Exclude<FormKind, "assign" | "creds">;
const LABELS: Record<AddKind, string> = {
  task: "مهمة جديدة",
  payment: "تسجيل دفعة",
  client: "عميل جديد",
  package: "باقة جديدة",
  expense: "مصروف جديد",
  appointment: "موعد جديد",
  member: "إضافة موظف",
  logos: "شعارات العملاء",
};

export function AddButton({ kind, label, className = "btn btn-primary", defaults, icon = true }: { kind: AddKind; label?: string; className?: string; defaults?: FormDefaults; icon?: boolean }) {
  const Icon = kind === "logos" ? Images : Plus;
  return (
    <button type="button" className={className} onClick={() => openForm({ kind, defaults })}>
      {icon && <Icon className="size-[18px]" aria-hidden />} {label ?? LABELS[kind]}
    </button>
  );
}

export function EditButton({ req, label, className = "icon-btn" }: { req: FormReq; label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => openForm(req)} aria-label={label} title={label}>
      <Pencil className="size-4" />
    </button>
  );
}
