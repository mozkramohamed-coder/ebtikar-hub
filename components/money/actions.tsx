"use client";

import { useState, useTransition } from "react";
import { ArrowLeftRight, Banknote, CalendarClock, CircleCheck, EllipsisVertical, Gift, HandCoins, Loader2, Pencil, Plus, ReceiptText, RotateCcw, Scale, Trash2, TrendingUp, UserCheck, UserX, Wallet } from "lucide-react";
import { deleteStaff, payAll, setStaffActive, undoSalaries } from "@/app/money-actions";
import type { PayrollRow } from "@/lib/accounts";
import { METHOD_LABELS } from "@/lib/constants";
import { fmtMonth, money } from "@/lib/format";
import { count } from "@/lib/plural";
import type { Expense, Method, Staff } from "@/lib/types";
import { openForm } from "../form-host";
import { Menu, type MenuItem } from "../menu";
import { confirm } from "../modal";
import { toast } from "../toast";

const OFFLINE = "تعذّر الاتصال. لم يتغير شيء.";

/** زر واحد لكل ما يمكن تسجيله في الحسابات */
export function RecordMenu({ acc }: { acc: boolean }) {
  const items: MenuItem[] = [
    { label: "دفعة من عميل", icon: HandCoins, onSelect: () => openForm({ kind: "payment" }) },
    { label: "مصروف", icon: ReceiptText, onSelect: () => openForm({ kind: "expense" }) },
    ...(acc
      ? [
          { label: "مرتب", icon: Banknote, href: "/money/salaries" },
          { label: "سلفة أو مكافأة أو خصم", icon: Gift, onSelect: () => openForm({ kind: "entry" }) },
          { label: "دخل آخر", icon: TrendingUp, onSelect: () => openForm({ kind: "move", defaults: { move: "income" } }) },
          { label: "سحب لنفسك", icon: Wallet, onSelect: () => openForm({ kind: "move", defaults: { move: "draw" } }) },
          { label: "تحويل بين حساباتك", icon: ArrowLeftRight, onSelect: () => openForm({ kind: "move", defaults: { move: "transfer" } }) },
        ]
      : []),
  ];
  return (
    <Menu label="تسجيل حركة" items={items} className="btn btn-primary">
      <Plus className="size-[18px]" aria-hidden /> تسجيل حركة
    </Menu>
  );
}

export function BalancesButton({ now, label = "تصحيح الأرصدة", className = "btn btn-secondary" }: { now: Record<Method, number>; label?: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => openForm({ kind: "balances", now })}>
      <Scale className="size-[18px]" aria-hidden /> {label}
    </button>
  );
}

/** الفاتورة المؤجلة: يفتح النموذج جاهزًا ليؤكد المبلغ والطريقة */
export function PayBillButton({ bill }: { bill: Expense }) {
  return (
    <button type="button" className="btn btn-soft btn-sm" onClick={() => openForm({ kind: "expense", item: bill, defaults: { pay: true } })}>
      <CircleCheck className="size-4" aria-hidden /> دفعتها
    </button>
  );
}

const undo = (ids: string[]) => ({
  label: "تراجع",
  run: async () => {
    const e = await undoSalaries(ids).catch(() => OFFLINE);
    toast(e ?? "أُلغي الصرف", e ? "bad" : "ok");
  },
});

export function PaySalaryButton({ row }: { row: PayrollRow }) {
  return (
    <button type="button" className="btn btn-soft btn-sm" onClick={() => openForm({ kind: "salary", row })}>
      <Banknote className="size-4" aria-hidden /> صرف المرتب
    </button>
  );
}

export function PayAllButton({ month, n, total }: { month: string; n: number; total: number }) {
  const [pending, start] = useTransition();
  const [method, setMethod] = useState<Method | null>(null);
  const pay = async (m: Method) => {
    const ok = await confirm({ title: "صرف كل المرتبات؟", text: `يُسجَّل اليوم صرف ما بقي من مرتبات ${fmtMonth(month)}: ${count(n, "salary")} بإجمالي ${money(total)} (${METHOD_LABELS[m]}). يمكنك التراجع بعدها.`, confirmLabel: "صرف الكل", tone: "primary" });
    if (!ok) return;
    setMethod(m);
    start(async () => {
      const r = await payAll(month, m).catch(() => ({ ids: [] as string[], error: OFFLINE }));
      setMethod(null);
      if (r.error) toast(r.error, "bad");
      else toast(`صُرف ${count(r.ids.length, "salary")}`, "ok", undo(r.ids));
    });
  };
  const busy = pending || !!method;
  return (
    <Menu label="صرف كل المرتبات" disabled={busy} className="btn btn-primary" items={(Object.entries(METHOD_LABELS) as [Method, string][]).map(([k, l]) => ({ label: l, onSelect: () => void pay(k) }))}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Banknote className="size-[18px]" aria-hidden />} صرف كل المرتبات
    </Menu>
  );
}

/** خيارات موظف في كشف المرتبات */
export function StaffMenu({ row }: { row: PayrollRow }) {
  const s = row.staff;
  const slip = row.slip;
  const add = (entry: "advance" | "bonus" | "deduction", label: string, icon: MenuItem["icon"]): MenuItem => ({ label, icon, onSelect: () => openForm({ kind: "entry", defaults: { staff: s.id, entry, month: row.month } }) });
  return (
    <Menu
      label={`خيارات ${s.name}`}
      items={[
        ...(s.active ? [add("advance", "سلفة", HandCoins)] : []),
        ...(s.active && !slip ? [add("bonus", "مكافأة", Gift), add("deduction", "خصم", CalendarClock)] : []),
        ...(slip
          ? [
              { label: "تعديل المصروف له", icon: Pencil, onSelect: () => openForm({ kind: "salary", row, item: slip }) },
              {
                label: "إلغاء الصرف",
                icon: RotateCcw,
                onSelect: async () => {
                  if (!(await confirm({ title: "إلغاء صرف المرتب؟", text: `يعود مرتب ${s.name} عن ${fmtMonth(slip.month)} غير مصروف، ويُحذف من المصروف والخزنة.`, confirmLabel: "إلغاء الصرف", cancelLabel: "رجوع" }))) return;
                  const e = await undoSalaries([slip.id]).catch(() => OFFLINE);
                  toast(e ?? "أُلغي الصرف", e ? "bad" : "ok");
                },
              },
            ]
          : []),
        ...staffItems(s),
      ]}
    >
      <EllipsisVertical className="size-[18px]" />
    </Menu>
  );
}

const staffItems = (s: Staff): MenuItem[] => [
  { label: "الراتب والبيانات", icon: Pencil, onSelect: () => openForm({ kind: "staff", item: s }) },
  {
    label: s.active ? "إيقاف المرتب" : "إعادة إلى المرتبات",
    icon: s.active ? UserX : UserCheck,
    onSelect: async () => {
      if (s.active && !(await confirm({ title: "إيقاف المرتب؟", text: `لن يظهر ${s.name} في مرتبات الشهور القادمة. تبقى مرتباته وسلفه السابقة محفوظة.`, confirmLabel: "إيقاف" }))) return;
      const e = await setStaffActive(s.id, !s.active).catch(() => OFFLINE);
      toast(e ?? (s.active ? "أُوقف المرتب" : "عاد إلى المرتبات"), e ? "bad" : "ok");
    },
  },
  {
    label: "حذف",
    icon: Trash2,
    danger: true,
    onSelect: async () => {
      let e: string | null = null;
      const ok = await confirm({ title: "حذف من المرتبات؟", text: `يُحذف ${s.name} من كشف المرتبات فقط، ولا يتأثر حسابه في المنصة.`, run: async () => void (e = await deleteStaff(s.id).catch(() => OFFLINE)) });
      if (ok) toast(e ?? "تم الحذف", e ? "bad" : "ok");
    },
  },
];

/** من أُوقف مرتبه */
export function StoppedMenu({ s }: { s: Staff }) {
  return (
    <Menu label={`خيارات ${s.name}`} items={staffItems(s)}>
      <EllipsisVertical className="size-[18px]" />
    </Menu>
  );
}

/** طلب سلفة ووفق عليه: يُسجَّل صرفه بضغطة، أو يُضاف صاحبه إلى المرتبات أولًا */
export function RecordAdvance({ request, member, staff, amount }: { request: string; member: string; staff: string | null; amount: number | null }) {
  return (
    <button
      type="button"
      className="btn btn-soft btn-sm"
      onClick={() => openForm(staff ? { kind: "entry", defaults: { staff, entry: "advance", amount: amount ?? undefined, request } } : { kind: "staff", defaults: { member } })}
    >
      <HandCoins className="size-4" aria-hidden /> {staff ? "تسجيل صرف السلفة" : "أضفه إلى المرتبات لتسجيل السلفة"}
    </button>
  );
}
