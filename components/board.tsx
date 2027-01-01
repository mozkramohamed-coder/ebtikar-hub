"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { EllipsisVertical } from "lucide-react";
import { STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { fmtNum } from "@/lib/format";
import type { Task, TaskStatus } from "@/lib/types";
import { openForm } from "./form-host";
import { Menu } from "./menu";
import { Assignee, changeStatus, DueLabel, STATUS_ICON, StatusMenu, taskMenu } from "./task-row";

export interface BoardTask {
  task: Task;
  client: string;
  remaining: number;
}
const DONE_SHOWN = 20;

/** لوحة بالسحب والإفلات على الكمبيوتر، وبقائمة الحالة على الجوال */
export function Board({ items, today, doneHref }: { items: BoardTask[]; today: string; doneHref: string }) {
  const [, start] = useTransition();
  const [list, move] = useOptimistic(items, (s, m: { id: string; to: TaskStatus }) => s.map((x) => (x.task.id === m.id ? { ...x, task: { ...x.task, status: m.to } } : x)));
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);

  const drop = (to: TaskStatus) => {
    const it = items.find((x) => x.task.id === drag);
    setDrag(null);
    setOver(null);
    if (!it || it.task.status === to) return;
    start(async () => {
      move({ id: it.task.id, to });
      await changeStatus(it.task, to);
    });
  };

  return (
    <div className="scroll-row snap-x snap-mandatory scroll-px-4 !gap-3 !pb-0 max-md:items-start md:grid md:!pb-3 md:grid-cols-4 md:!gap-4 md:overflow-visible">
      {STATUS_ORDER.map((s) => {
        const col = list.filter((x) => x.task.status === s);
        const shown = s === "done" ? col.slice(0, DONE_SHOWN) : col;
        const Icon = STATUS_ICON[s];
        return (
          <section
            key={s}
            aria-label={STATUS_LABELS[s]}
            className={`flex w-[82vw] max-w-80 shrink-0 snap-start flex-col max-md:max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-170px)] rounded-2xl border-2 p-3 transition-colors duration-200 md:w-auto md:max-w-none ${over === s && drag ? "border-[color:var(--color-b-400)] bg-b-50" : "border-transparent bg-surface-2"}`}
            onDragOver={(e) => {
              if (!drag) return;
              e.preventDefault();
              setOver(s);
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              drop(s);
            }}
          >
            <h2 className="mb-3 flex items-center gap-2 px-1 font-bold">
              <Icon className="size-4 text-ink-3" aria-hidden />
              <span className="flex-1">{STATUS_LABELS[s]}</span>
              <span className="num grid h-6 min-w-6 place-items-center rounded-full bg-surface px-2 text-xs text-ink-2">{fmtNum(col.length)}</span>
            </h2>
            <div className="flex min-h-0 flex-1 flex-col gap-2 max-md:-mx-1 max-md:overflow-y-auto max-md:px-1 max-md:pb-1">
              {shown.map(({ task: t, client, remaining }) => (
                <article
                  key={t.id}
                  data-row={t.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", t.title);
                    setDrag(t.id);
                  }}
                  onDragEnd={() => (setDrag(null), setOver(null))}
                  className={`card shrink-0 cursor-grab p-3 transition duration-200 hover:shadow-[var(--shadow-lift)] active:cursor-grabbing data-[leaving=true]:scale-95 data-[leaving=true]:opacity-0 ${drag === t.id ? "rotate-1 opacity-50" : ""}`}
                >
                  <div className="flex items-start gap-1">
                    <button type="button" className="min-w-0 flex-1 text-start leading-6 font-semibold break-words hover:text-b-700" onClick={() => openForm({ kind: "task", item: t })}>
                      {t.title}
                    </button>
                    <Menu label={`خيارات ${t.title}`} className="icon-btn -me-1.5 -mt-1.5 !size-9" items={taskMenu(t, remaining)}>
                      <EllipsisVertical className="size-4" />
                    </Menu>
                  </div>
                  <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-ink-3">
                    <span className="max-w-full truncate">{client}</span>
                    <span>{typeLabel(t.type)}</span>
                    <DueLabel task={t} today={today} />
                    <Assignee task={t} />
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <StatusMenu task={t} />
                    {!t.package_id && t.price > 0 && <span className="num text-sm font-bold">{fmtNum(t.price, 2)}</span>}
                  </div>
                </article>
              ))}
              {col.length === 0 && <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-line-2 px-2 py-8 text-center text-sm text-ink-3">{drag ? "أفلت هنا" : "لا مهام"}</p>}
              {col.length > shown.length && (
                <Link href={doneHref} className="btn btn-ghost btn-sm">
                  عرض الكل ({fmtNum(col.length)})
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
