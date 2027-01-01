"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Check, CircleDashed, Clock3, Copy, EllipsisVertical, Eye, HandCoins, Pencil, Trash2, UserRound, UserRoundCheck } from "lucide-react";
import { setTaskStatus } from "@/app/actions";
import { STATUS_COLORS, STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { diffDays, fmtDate, fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import type { Task, TaskStatus } from "@/lib/types";
import { removeRow } from "./delete-button";
import { openForm } from "./form-host";
import { Menu, type MenuItem } from "./menu";
import { toast } from "./toast";

export const STATUS_ICON = { todo: CircleDashed, doing: Clock3, review: Eye, done: Check };
type Mini = Pick<Task, "id" | "status" | "completed_at">;

/** يحفظ الحالة ويعرض «تراجع» يعيد الحالة وتاريخ التسليم كما كانا */
export async function changeStatus(t: Mini, to: TaskStatus) {
  const e = await setTaskStatus(t.id, to).catch(() => "تعذّر الاتصال. لم تتغير الحالة.");
  if (e) return toast(e, "bad");
  toast(to === "done" ? "تم تسليم المهمة" : `أصبحت المهمة: ${STATUS_LABELS[to]}`, "ok", {
    label: "تراجع",
    run: async () => {
      const u = await setTaskStatus(t.id, t.status, t.completed_at).catch(() => "تعذّر التراجع.");
      if (u) toast(u, "bad");
    },
  });
}

export function StatusMenu({ task }: { task: Mini }) {
  const [pending, start] = useTransition();
  const [status, set] = useOptimistic(task.status);
  const Icon = STATUS_ICON[status];
  return (
    <Menu
      label={`الحالة: ${STATUS_LABELS[status]}. اضغط للتغيير`}
      disabled={pending}
      className={`badge h-8 px-3 transition-[background-color,color,box-shadow,scale] duration-200 hover:ring-2 hover:ring-b-200 active:scale-95 ${STATUS_COLORS[status]}`}
      items={STATUS_ORDER.map((s) => ({
        label: STATUS_LABELS[s],
        icon: STATUS_ICON[s],
        active: s === status,
        onSelect: () => {
          if (s === status) return;
          start(async () => {
            set(s);
            await changeStatus(task, s);
          });
        },
      }))}
    >
      <Icon key={status} className="size-3.5 animate-pop" aria-hidden />
      {STATUS_LABELS[status]}
    </Menu>
  );
}

export function taskMenu(task: Task, remaining: number): MenuItem[] {
  return [
    { label: "تعديل", icon: Pencil, onSelect: () => openForm({ kind: "task", item: task }) },
    { label: task.assignment ? "متابعة التنفيذ" : "إسناد لموظف", icon: task.assignment ? UserRoundCheck : UserRound, onSelect: () => openForm({ kind: "assign", item: task }) },
    { label: "تكرار المهمة", icon: Copy, onSelect: () => openForm({ kind: "task", item: task, copy: true }) },
    ...(remaining > 0 ? [{ label: "تسجيل الدفع", icon: HandCoins, onSelect: () => openForm({ kind: "payment", defaults: { client: task.client_id, target: task.id, amount: remaining } }) }] : []),
    {
      label: "حذف",
      icon: Trash2,
      danger: true,
      onSelect: () => removeRow("task", task.id, { title: "حذف المهمة؟", text: `ستُحذف «${task.title}» نهائيًا. الدفعات المرتبطة بها تبقى وتتحول إلى دفعات عامة.` }),
    },
  ];
}

/** اسم الموظف المسؤول؛ يفتح متابعة التنفيذ */
export function Assignee({ task }: { task: Task }) {
  if (!task.assignment) return null;
  return (
    <button type="button" onClick={() => openForm({ kind: "assign", item: task })} className="inline-flex max-w-full items-center gap-1 font-semibold text-b-700 hover:underline" aria-label={`متابعة التنفيذ: ${task.assignment.name}`}>
      <UserRound className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{task.assignment.name}</span>
    </button>
  );
}

export function DueLabel({ task, today }: { task: Pick<Task, "due_date" | "status">; today: string }) {
  if (!task.due_date) return null;
  const n = task.status !== "done" ? diffDays(task.due_date, today) : null;
  if (n !== null && n < 0) return <span className="font-semibold text-bad-ink">متأخرة {count(-n, "day")}</span>;
  if (n === 0) return <span className="font-semibold text-warn-ink">اليوم</span>;
  if (n === 1) return <span className="font-semibold text-ink-2">غدًا</span>;
  return <span>{fmtDate(task.due_date)}</span>;
}

export function TaskRow({ task, clientName, remaining, today, packageName, showClient = true }: { task: Task; clientName: string; remaining: number; today: string; packageName?: string; showClient?: boolean }) {
  const done = task.status === "done";
  return (
    <div className="collapsible" data-row={task.id}>
      <div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-3.5 transition-colors hover:bg-page/70 md:grid-cols-[minmax(0,1fr)_104px_128px_40px] md:gap-x-4 md:px-5">
          <div className="order-1 min-w-0">
            <button type="button" onClick={() => openForm({ kind: "task", item: task })} className={`block max-w-full text-start font-semibold break-words transition-colors hover:text-b-700 md:truncate ${done ? "text-ink-3 line-through decoration-1" : ""}`}>
              {task.title}
            </button>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] text-ink-3">
              {showClient && (
                <Link href={`/clients/${task.client_id}`} className="max-w-full truncate font-semibold text-ink-2 hover:text-b-700">
                  {clientName}
                </Link>
              )}
              <span>{typeLabel(task.type)}</span>
              {packageName && <span className="text-b-700">ضمن «{packageName}»</span>}
              <DueLabel task={task} today={today} />
              <Assignee task={task} />
            </p>
            {task.notes && <p className="mt-1 truncate text-[13px] text-ink-3">{task.notes}</p>}
          </div>
          <div className="order-2 -me-2 self-start md:order-4 md:me-0 md:self-center">
            <Menu label={`خيارات ${task.title}`} items={taskMenu(task, remaining)}>
              <EllipsisVertical className="size-[18px]" />
            </Menu>
          </div>
          <div className="order-3 md:order-3 md:justify-self-start">
            <StatusMenu task={task} />
          </div>
          <div className="num order-4 text-end text-sm leading-5 md:order-2">
            {!task.package_id && task.price > 0 && (
              <>
                <span className="block font-bold">{fmtNum(task.price, 2)}</span>
                {remaining > 0 ? remaining < task.price ? <span className="block text-xs text-warn-ink">متبقٍ {fmtNum(remaining, 2)}</span> : <span className="block text-xs text-warn-ink">لم تُدفع</span> : <span className="block text-xs text-ok-ink">مدفوعة</span>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
