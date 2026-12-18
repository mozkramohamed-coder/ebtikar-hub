"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { Check, CircleDashed, Clock3, Eye, Pencil, Trash2 } from "lucide-react";
import { deleteTask, setTaskStatus } from "@/app/actions";
import { STATUS_COLORS, STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { diffDays, fmtDate, fmtNum } from "@/lib/format";
import type { Task, TaskStatus } from "@/lib/types";
import { Confirm, Drawer } from "./modal";
import { TaskForm, type Opt } from "./forms/task-form";
import { toast } from "./toast";

const ICON = { todo: CircleDashed, doing: Clock3, review: Eye, done: Check };

/** زر الحالة: يتغير فورًا (تحديث متفائل) ويرجع لو فشل الحفظ */
export function StatusButton({ task, compact = false }: { task: Pick<Task, "id" | "status">; compact?: boolean }) {
  const [pending, start] = useTransition();
  const [status, setOptimistic] = useOptimistic(task.status);
  const next = (s: TaskStatus): TaskStatus => STATUS_ORDER[(STATUS_ORDER.indexOf(s) + 1) % STATUS_ORDER.length];
  const Icon = ICON[status];
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const to = next(status);
          setOptimistic(to);
          const err = await setTaskStatus(task.id, to);
          if (err) toast(err, "bad");
          else if (to === "done") toast("تم التسليم ✓");
        })
      }
      className={`badge cursor-pointer transition hover:ring-2 hover:ring-b-200 disabled:cursor-wait ${STATUS_COLORS[status]} ${compact ? "" : "h-7 px-3"}`}
      title="اضغط لنقل المهمة للحالة التالية"
      aria-label={`الحالة: ${STATUS_LABELS[status]}. اضغط للتغيير`}
    >
      <Icon className="size-3.5" aria-hidden />
      {STATUS_LABELS[status]}
    </button>
  );
}

export function TaskRow({
  task,
  clientName,
  remaining,
  today,
  packageName,
  opts,
  showClient = true,
}: {
  task: Task;
  clientName: string;
  remaining: number;
  today: string;
  packageName?: string;
  opts: { clients: Opt[]; packages: Opt[]; types: string[] };
  showClient?: boolean;
}) {
  const late = task.due_date && task.status !== "done" ? diffDays(task.due_date, today) : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition hover:bg-page/60">
      <div className="min-w-0 flex-1 basis-60">
        <p className={`truncate font-semibold ${task.status === "done" ? "text-ink-3 line-through decoration-1" : ""}`}>{task.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
          {showClient && (
            <Link href={`/clients/${task.client_id}`} className="font-semibold text-ink-2 hover:text-b-700">
              {clientName}
            </Link>
          )}
          <span>{typeLabel(task.type)}</span>
          {packageName && <span className="text-b-700">ضمن «{packageName}»</span>}
          {task.due_date && (
            <span className={late !== null && late < 0 ? "font-semibold text-bad-ink" : late === 0 ? "font-semibold text-warn-ink" : ""}>
              {late !== null && late < 0 ? `متأخرة ${fmtNum(-late)} يوم` : late === 0 ? "اليوم" : fmtDate(task.due_date)}
            </span>
          )}
        </p>
      </div>
      {!task.package_id && task.price > 0 && (
        <div className="num w-28 text-end text-sm">
          <span className="font-bold">{fmtNum(task.price)}</span>
          {remaining > 0 ? <span className="block text-xs text-warn-ink">متبقٍ {fmtNum(remaining)}</span> : <span className="block text-xs text-ok-ink">مدفوعة</span>}
        </div>
      )}
      <StatusButton task={task} />
      <div className="flex items-center gap-1">
        <Drawer
          title="تعديل المهمة"
          trigger={(open) => (
            <button onClick={open} className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="تعديل المهمة">
              <Pencil className="size-4" />
            </button>
          )}
        >
          {(close) => <TaskForm {...opts} task={task} onDone={close} />}
        </Drawer>
        <Confirm
          title="حذف المهمة؟"
          text={`سيتم حذف «${task.title}» نهائيًا. الدفعات المرتبطة بها تبقى وتتحول لدفعات عامة.`}
          onConfirm={async () => {
            const e = await deleteTask(task.id);
            toast(e ?? "تم حذف المهمة", e ? "bad" : "ok");
          }}
          trigger={(open) => (
            <button onClick={open} className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-bad-bg hover:text-bad-ink" aria-label="حذف المهمة">
              <Trash2 className="size-4" />
            </button>
          )}
        />
      </div>
    </div>
  );
}
