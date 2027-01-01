"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { CalendarClock, CalendarPlus, CalendarX2, Check, CircleDashed, Clock3, Copy, EllipsisVertical, Eye, HandCoins, Pencil, RotateCcw, Trash2, UserRound, UserRoundCheck } from "lucide-react";
import { setTaskDue, setTaskStatus } from "@/app/actions";
import { STATUS_COLORS, STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { addDays, diffDays, fmtDate, fmtNum, fmtWeekday, toCairoDate } from "@/lib/format";
import { count } from "@/lib/plural";
import { waiting } from "@/lib/task-groups";
import type { Task, TaskStatus } from "@/lib/types";
import { removeRow } from "./delete-button";
import { openForm } from "./form-host";
import { Menu, type MenuItem } from "./menu";
import { useSelect } from "./select-tasks";
import { toast } from "./toast";
import { ClientAvatar } from "./ui";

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

/** الحالة كما يراها المستخدم الآن؛ تتغير فورًا وتعود وحدها إن فشل الحفظ */
function useStatus(task: Mini) {
  const [pending, start] = useTransition();
  const [status, set] = useOptimistic(task.status);
  const to = (s: TaskStatus) => {
    if (s === status || pending) return;
    start(async () => {
      set(s);
      // مهلة قصيرة حتى تُرى علامة التسليم قبل أن يختفي الصف
      await Promise.all([changeStatus(task, s), s === "done" && new Promise((r) => setTimeout(r, 950))]);
    });
  };
  return { status, pending, to };
}

function StatusPill({ status, pending, to, quiet = false, text = false }: ReturnType<typeof useStatus> & { quiet?: boolean; text?: boolean }) {
  const Icon = STATUS_ICON[status];
  const plain = quiet && (status === "todo" || status === "done"); // الدائرة في أول الصف تقولها بالفعل
  return (
    <Menu
      label={`الحالة: ${STATUS_LABELS[status]}. اضغط للتغيير`}
      disabled={pending}
      className={text ? `-my-1 inline-flex items-center gap-1 py-1 font-semibold hover:underline ${status === "review" ? "text-warn-ink" : "text-b-700"}` : `badge h-8 px-3 transition-[background-color,color,box-shadow,scale] duration-200 hover:ring-2 hover:ring-b-200 active:scale-95 ${plain ? `${status === "done" ? "text-ok-ink" : "text-ink-3"} hover:bg-surface` : STATUS_COLORS[status]}`}
      items={STATUS_ORDER.map((s) => ({ label: STATUS_LABELS[s], icon: STATUS_ICON[s], active: s === status, onSelect: () => to(s) }))}
    >
      {!text && !plain && <Icon key={status} className="size-3.5 animate-pop" aria-hidden />}
      {STATUS_LABELS[status]}
    </Menu>
  );
}

export function StatusMenu({ task }: { task: Mini }) {
  return <StatusPill {...useStatus(task)} />;
}

const RING: Record<TaskStatus, string> = { todo: "text-[#a3a9c0]", doing: "text-b-600", review: "text-warn", done: "text-ok" };
const PART: Record<TaskStatus, number> = { todo: 0, doing: 0.5, review: 0.78, done: 1 };

/** دائرة تمتلئ مع تقدّم المهمة. ضغطة واحدة تسلّمها، وعلى المسلَّمة تعيد فتحها */
function StatusRing({ title, status, pending, to }: ReturnType<typeof useStatus> & { title: string }) {
  const done = status === "done";
  const name = done ? `إعادة فتح «${title}»` : `تسليم «${title}» (${STATUS_LABELS[status]})`;
  return (
    <button type="button" disabled={pending} onClick={() => to(done ? "doing" : "done")} aria-label={name} title={done ? "إعادة فتح المهمة" : `${STATUS_LABELS[status]}. اضغط لتسليمها`} className={`group/ring -m-2 grid size-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${RING[status]}`}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="9.5" fill={done ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" className={done ? "" : "transition-colors group-hover/ring:fill-ok-bg group-hover/ring:stroke-ok"} />
        {!done && PART[status] > 0 && <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${PART[status] * 18.85} 18.85`} transform="rotate(-90 12 12)" className="transition-opacity group-hover/ring:opacity-0" />}
        <path d="m7.8 12.4 2.9 2.9 5.6-6" fill="none" stroke={done ? "#fff" : "var(--color-ok)"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={done ? "check-draw" : "opacity-0 transition-opacity group-hover/ring:opacity-100"} />
      </svg>
    </button>
  );
}

const STEP: Record<TaskStatus, [string, TaskStatus, typeof Clock3]> = {
  todo: ["بدء التنفيذ", "doing", Clock3],
  doing: ["إرسال للمراجعة", "review", Eye],
  review: ["إعادة للتنفيذ", "doing", RotateCcw],
  done: ["إعادة فتح المهمة", "doing", RotateCcw],
};

export function taskMenu(task: Task, remaining: number, to?: (s: TaskStatus) => void): MenuItem[] {
  const [label, next, icon] = STEP[task.status];
  const items: (MenuItem | false)[] = [
    ...(waiting(task) ? [{ label: "مراجعة التسليم", icon: Eye, onSelect: () => openForm({ kind: "assign", item: task }) }] : []),
    ...(to ? [{ label, icon, onSelect: () => to(next) }] : []),
    { label: "تعديل", icon: Pencil, onSelect: () => openForm({ kind: "task", item: task }) },
    !waiting(task) && { label: task.assignment ? "متابعة التنفيذ" : "إسناد لموظف", icon: task.assignment ? UserRoundCheck : UserRound, onSelect: () => openForm({ kind: "assign", item: task }) },
    { label: "تكرار المهمة", icon: Copy, onSelect: () => openForm({ kind: "task", item: task, copy: true }) },
    ...(remaining > 0 ? [{ label: "تسجيل الدفع", icon: HandCoins, onSelect: () => openForm({ kind: "payment", defaults: { client: task.client_id, target: task.id, amount: remaining } }) }] : []),
    {
      label: "حذف",
      icon: Trash2,
      danger: true,
      onSelect: () => removeRow("task", task.id, { title: "حذف المهمة؟", text: `ستُحذف «${task.title}» نهائيًا. الدفعات المرتبطة بها تبقى وتتحول إلى دفعات عامة.` }),
    },
  ];
  return items.filter((x): x is MenuItem => !!x);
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

export function DueLabel({ task, today }: { task: Pick<Task, "due_date" | "status"> & { completed_at?: string | null }; today: string }) {
  if (task.status === "done" && task.completed_at) return <span>سُلّمت {fmtDate(toCairoDate(task.completed_at))}</span>;
  if (!task.due_date) return null;
  const n = task.status !== "done" ? diffDays(task.due_date, today) : null;
  if (n !== null && n < 0) return <span className="font-semibold text-bad-ink">متأخرة {count(-n, "day")}</span>;
  if (n === 0) return <span className="font-semibold text-warn-ink">اليوم</span>;
  if (n === 1) return <span className="font-semibold text-ink-2">غدًا</span>;
  if (n !== null && n < 7) return <span className="font-semibold text-ink-2">{fmtWeekday(task.due_date)}</span>;
  return <span>{fmtDate(task.due_date)}</span>;
}

async function changeDue(task: Task, to: string | null, today: string) {
  const e = await setTaskDue(task.id, to).catch(() => "تعذّر الاتصال. لم يتغير الموعد.");
  if (e) return toast(e, "bad");
  const n = to ? diffDays(to, today) : 0;
  toast(!to ? "أصبحت المهمة بلا موعد" : `الموعد: ${n === 0 ? "اليوم" : n === 1 ? "غدًا" : `${fmtWeekday(to)} ${fmtDate(to)}`}`, "ok", {
    label: "تراجع",
    run: async () => {
      const u = await setTaskDue(task.id, task.due_date).catch(() => "تعذّر التراجع.");
      if (u) toast(u, "bad");
    },
  });
}

/** الموعد نفسه زر: يغيّره باختيار واحد بدل فتح نموذج التعديل */
function DueMenu({ task, today }: { task: Task; today: string }) {
  const [pending, start] = useTransition();
  const [due, set] = useOptimistic(task.due_date);
  if (task.status === "done") return <span className="text-[13px] text-ink-3"><DueLabel task={task} today={today} /></span>;
  const pick = (to: string | null) => () => {
    if (to === due) return;
    start(async () => {
      set(to);
      await changeDue(task, to, today);
    });
  };
  // أسبوع العمل ينتهي الخميس؛ يظهر إن لم يكن هو اليوم أو غدًا
  const thu = Array.from({ length: 5 }, (_, i) => addDays(today, i + 2)).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 4);
  const quick: [string, string][] = [["اليوم", today], ["غدًا", addDays(today, 1)], ...(thu ? [[fmtWeekday(thu), thu] as [string, string]] : []), ["بعد أسبوع", addDays(today, 7)]];
  const Icon = due ? CalendarClock : CalendarPlus;
  return (
    <Menu
      label={due ? `الموعد: ${fmtDate(due)}. اضغط لتغييره` : `حدّد موعدًا لمهمة «${task.title}»`}
      title={due ? "تغيير الموعد" : "حدّد موعدًا"}
      disabled={pending}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] whitespace-nowrap text-ink-3 transition hover:bg-surface-2 hover:text-ink active:scale-95 disabled:opacity-60`}
      items={[
        ...quick.map(([l, d]) => ({ label: `${l}، ${fmtDate(d)}`, icon: CalendarClock, active: d === due, onSelect: pick(d) })),
        { label: "تاريخ آخر…", icon: Pencil, onSelect: () => openForm({ kind: "task", item: task, defaults: { focus: "due_date" } }) },
        ...(due ? [{ label: "إزالة الموعد", icon: CalendarX2, onSelect: pick(null) }] : []),
      ]}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {due ? <span className="@max-md:hidden"><DueLabel task={{ ...task, due_date: due }} today={today} /></span> : <span className="@max-sm:sr-only">حدّد موعدًا</span>}
    </Menu>
  );
}

/** تسليم موظف ينتظر رأيك: يفتح ما سلّمه مع «اعتماد» و«طلب تعديل» */
function ReviewButton({ task, className }: { task: Task; className: string }) {
  return (
    <button type="button" className={className} onClick={() => openForm({ kind: "assign", item: task })} aria-label={`مراجعة تسليم «${task.title}»`}>
      مراجعة التسليم
    </button>
  );
}

/** «لم تُدفع» تنبيه فقط بعد التسليم؛ قبله أمر طبيعي */
function Price({ task, remaining }: { task: Task; remaining: number }) {
  if (task.package_id || task.price <= 0) return null;
  const left = remaining <= 0 ? "مدفوعة" : remaining < task.price ? `متبقٍ ${fmtNum(remaining, 2)}` : "لم تُدفع";
  return (
    <>
      <span className="num font-bold text-ink">{fmtNum(task.price, 2)}</span> <span className={`num text-xs ${remaining <= 0 ? "text-ok-ink" : task.status === "done" ? "text-warn-ink" : "text-ink-3"}`}>{left}</span>
    </>
  );
}

export interface TaskRowProps {
  task: Task;
  clientName: string;
  logo?: string | null;
  remaining: number;
  today: string;
  packageName?: string;
  /** false داخل مجموعة عنوانها العميل نفسه */
  showClient?: boolean;
  /** المجموعة تذكر اليوم بالفعل، فلا يُكرَّر في الصف الضيق */
  dayShown?: boolean;
  /** القائمة لا تعرض المسلَّم، فيُطوى الصف بعد تسليمه */
  leaves?: boolean;
}

/**
 * صف مهمة يتكيّف مع عرض الحاوية (@container) لا الشاشة:
 * الواسع أعمدة متحاذية، والضيق سطر للعنوان وتحته التفاصيل الموجودة فقط.
 */
export function TaskRow(props: TaskRowProps) {
  return useSelect()?.on ? <PickRow {...props} /> : <FullRow {...props} />;
}

/** أثناء التحديد: الصف كله مربع اختيار، بلا أزرار تُضغط بالخطأ */
function PickRow({ task, clientName, remaining, today, packageName, showClient = true }: TaskRowProps) {
  const s = useSelect()!;
  const on = s.has(task.id);
  return (
    <label data-row={task.id} className={`flex min-h-[54px] cursor-pointer items-center gap-3 px-4 py-2 transition-colors select-none @3xl:gap-4 @3xl:px-5 ${on ? "bg-b-50" : "hover:bg-page/70"}`}>
      <input type="checkbox" data-pick={task.id} checked={on} onChange={(e) => s.toggle(task.id, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey)} className="m-0.5 size-5 shrink-0 accent-b-600" />
      <span className="min-w-0 flex-1">
        <span className="block leading-6 font-semibold break-words">{task.title}</span>
        <span className="flex flex-wrap items-center gap-x-2.5 text-[13px] leading-5 text-ink-3">
          {showClient && <span className="max-w-full truncate font-semibold text-ink-2">{clientName}</span>}
          <span>{typeLabel(task.type)}</span>
          {packageName && <span className="min-w-0 truncate">ضمن «{packageName}»</span>}
          <DueLabel task={task} today={today} />
          {task.assignment && <span className="font-semibold text-ink-2">{task.assignment.name}</span>}
          <span className="empty:hidden"><Price task={task} remaining={remaining} /></span>
        </span>
      </span>
      {task.status !== "todo" && <span className={`badge h-7 shrink-0 px-2.5 ${STATUS_COLORS[task.status]}`}>{STATUS_LABELS[task.status]}</span>}
    </label>
  );
}

function FullRow({ task, clientName, logo, remaining, today, packageName, showClient = true, dayShown = false, leaves = false }: TaskRowProps) {
  const s = useStatus(task);
  const delivering = s.status === "done" && task.status !== "done";
  const priced = !task.package_id && task.price > 0;
  const type = typeLabel(task.type);
  const toReview = waiting(task) && s.status === "review";
  return (
    <div className="collapsible" data-row={task.id} data-delivered={(leaves && delivering) || undefined}>
      <div>
        <div className="flex min-h-[54px] items-center gap-3 px-4 py-2 transition-colors hover:bg-page/70 @3xl:gap-4 @3xl:px-5">
          <StatusRing title={task.title} {...s} />
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => openForm({ kind: "task", item: task })} className={`block max-w-full text-start leading-6 font-semibold break-words transition-colors hover:text-b-700 ${delivering ? "text-ink-3 line-through decoration-1" : task.status === "done" ? "text-ink-2" : ""}`}>
              {task.title}
            </button>
            <div className="flex flex-wrap items-center gap-x-2.5 text-[13px] leading-5 text-ink-3 empty:hidden">
              {showClient && (
                <Link href={`/clients/${task.client_id}`} className="max-w-full truncate font-semibold text-ink-2 hover:text-b-700 @3xl:hidden">
                  {clientName}
                </Link>
              )}
              {showClient && <span>{type}</span>}
              {packageName && <span className="min-w-0 truncate">ضمن «{packageName}»</span>}
              {!dayShown && task.status !== "done" && task.due_date && <span className="@md:hidden"><DueLabel task={task} today={today} /></span>}
              {(task.status === "doing" || task.status === "review") && <span className="@xl:hidden">{toReview ? <ReviewButton task={task} className="-my-1 py-1 font-bold text-b-700 underline underline-offset-4" /> : <StatusPill {...s} text />}</span>}
              {priced && <span className="@3xl:hidden"><Price task={task} remaining={remaining} /></span>}
              {task.assignment && <Assignee task={task} />}
            </div>
            {task.notes && <p className="truncate text-[13px] leading-5 text-ink-3">{task.notes}</p>}
          </div>

          {showClient && (
            <Link href={`/clients/${task.client_id}`} className="hidden w-44 shrink-0 items-center gap-2 text-sm font-semibold text-ink-2 hover:text-b-700 @3xl:flex">
              <ClientAvatar name={clientName} logo={logo} className="size-7 !text-xs" />
              <span className="truncate">{clientName}</span>
            </Link>
          )}
          {!showClient && <span className="max-w-24 shrink-0 truncate text-[13px] text-ink-3 @md:w-16 @xl:w-20">{type}</span>}
          <div className="flex shrink-0 @md:w-28 @xl:w-32">
            <DueMenu task={task} today={today} />
          </div>
          <div className="hidden w-24 shrink-0 flex-col text-sm leading-5 @3xl:flex">
            <Price task={task} remaining={remaining} />
          </div>
          <div className="w-32 shrink-0 @max-xl:hidden">
            {toReview ? <ReviewButton task={task} className="btn btn-soft btn-sm !px-3" /> : <StatusPill {...s} quiet />}
          </div>
          <div className="-me-2 shrink-0 @3xl:me-0">
            <Menu label={`خيارات ${task.title}`} items={taskMenu(task, remaining, s.to)}>
              <EllipsisVertical className="size-[18px]" />
            </Menu>
          </div>
        </div>
      </div>
    </div>
  );
}
