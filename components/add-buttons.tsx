"use client";

import { Images, Pencil, Plus } from "lucide-react";
import { openForm, type AddKind, type FormDefaults, type FormReq } from "./form-host";

const LABELS: Record<AddKind, string> = {
  task: "مهمة جديدة",
  payment: "تسجيل دفعة",
  client: "عميل جديد",
  package: "باقة جديدة",
  expense: "مصروف جديد",
  appointment: "موعد جديد",
  member: "إضافة موظف",
  logos: "شعارات العملاء",
  staff: "إضافة موظف",
  entry: "سلفة أو مكافأة",
  move: "حركة مال",
};

export function AddButton({ kind, label, className = "btn btn-primary", defaults, icon = true, iconOnly = false }: { kind: AddKind; label?: string; className?: string; defaults?: FormDefaults; icon?: boolean; iconOnly?: boolean }) {
  const Icon = kind === "logos" ? Images : Plus;
  return (
    <button type="button" className={className} onClick={() => openForm({ kind, defaults })} title={iconOnly ? label : undefined}>
      {icon && <Icon className="size-[18px] shrink-0" aria-hidden />} <span className={iconOnly ? "sr-only" : "truncate"}>{label ?? LABELS[kind]}</span>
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
