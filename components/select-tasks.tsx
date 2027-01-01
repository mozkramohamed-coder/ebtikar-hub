"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, CheckCheck, ChevronDown, Layers, ListTodo, SquareCheckBig, Trash2, X } from "lucide-react";
import { deleteTasks, restoreTasks } from "@/app/bulk-actions";
import { fmtNum, money } from "@/lib/format";
import { count, countObj } from "@/lib/plural";
import type { Batch, Pickable } from "@/lib/task-groups";
import { useApp } from "./app-context";
import { openForm } from "./form-host";
import { Menu, type MenuItem } from "./menu";
import { confirm } from "./modal";
import { toast } from "./toast";

interface Select {
  on: boolean;
  setOn: (v: boolean) => void;
  has: (id: string) => boolean;
  /** range: من آخر مهمة ضُغطت إلى هذه، بترتيب ظهورها (Shift) */
  toggle: (id: string, v: boolean, range?: boolean) => void;
  setMany: (ids: string[], v: boolean) => void;
}
const Ctx = createContext<Select | null>(null);
/** null خارج قائمة تقبل التحديد */
export const useSelect = () => useContext(Ctx);

/** يتيح تحديد عدة مهام في القائمة التي بداخله، وحذفها أو نقلها مرة واحدة */
export function SelectTasks({ items, batches, className, children }: { items: Pickable[]; batches: Batch[]; className?: string; children: ReactNode }) {
  const [on, setMode] = useState(false);
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const anchor = useRef<string | null>(null);

  const setMany = useCallback((list: string[], v: boolean) => {
    setIds((old) => {
      const next = new Set(old);
      for (const id of list) if (v) next.add(id);
        else next.delete(id);
      return next;
    });
  }, []);
  const setOn = useCallback((v: boolean) => {
    setMode(v);
    setIds(new Set());
    anchor.current = null;
  }, []);
  const toggle = useCallback(
    (id: string, v: boolean, range = false) => {
      const seen = range && anchor.current ? [...document.querySelectorAll<HTMLElement>("[data-pick]")].map((el) => el.dataset.pick!) : [];
      const [a, b] = [seen.indexOf(anchor.current ?? ""), seen.indexOf(id)].sort((x, y) => x - y);
      setMany(a >= 0 ? seen.slice(a, b + 1) : [id], v);
      anchor.current = id;
    },
    [setMany],
  );

  useEffect(() => {
    if (!on) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open], :popover-open") && setOn(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [on, setOn]);

  const value = useMemo<Select>(() => ({ on, setOn, toggle, setMany, has: (id) => ids.has(id) }), [on, ids, setOn, toggle, setMany]);
  // ما خرج من القائمة بتصفية أو حذف لا يدخل في العدد ولا في الحذف
  const chosen = useMemo(() => (on ? items.filter((i) => ids.has(i.id)) : []), [on, items, ids]);

  return (
    <Ctx.Provider value={value}>
      <div className={className}>
        {children}
        {on && items.length > 0 && <Bar items={items} batches={batches} chosen={chosen} />}
      </div>
    </Ctx.Provider>
  );
}

export function SelectToggle() {
  const s = useSelect();
  if (!s) return null;
  return (
    <button type="button" className="btn btn-secondary btn-sm" aria-label={s.on ? "إنهاء التحديد" : "تحديد عدة مهام"} onClick={() => s.setOn(!s.on)}>
      {s.on ? <X className="size-4" aria-hidden /> : <SquareCheckBig className="size-4" aria-hidden />} {s.on ? <>إنهاء<span className="max-sm:hidden"> التحديد</span></> : "تحديد"}
    </button>
  );
}

/** في رأس كل مجموعة: يحدد مهامها كلها */
export function PickGroup({ ids, name }: { ids: string[]; name: string }) {
  const s = useSelect();
  if (!s?.on) return null;
  const all = ids.every(s.has);
  return (
    <button type="button" className="link min-h-9 px-1 text-sm" aria-label={`${all ? "إلغاء تحديد" : "تحديد"} كل مهام ${name}`} onClick={() => s.setMany(ids, !all)}>
      {all ? "إلغاء الكل" : "تحديد الكل"}
    </button>
  );
}

function Bar({ items, batches, chosen }: { items: Pickable[]; batches: Batch[]; chosen: Pickable[] }) {
  const s = useSelect()!;
  const { clients } = useApp();
  const n = chosen.length;
  const unseen = chosen.filter((i) => i.unseen).length;
  const only = (list: Pickable[]) => () => {
    s.setMany(items.map((i) => i.id), false);
    s.setMany(list.map((i) => i.id), true);
  };
  const open = items.filter((i) => !i.done);
  const quick: MenuItem[] = [
    { label: `الكل (${fmtNum(items.length)})`, icon: CheckCheck, onSelect: only(items) },
    ...(open.length && open.length < items.length ? [{ label: `غير المسلَّمة (${fmtNum(open.length)})`, icon: ListTodo, onSelect: only(open) }] : []),
    ...batches.map((b, k) => ({ label: `أُضيفت معًا ${b.when} (${fmtNum(b.n)})`, icon: Layers, onSelect: only(items.filter((i) => i.batch === k)) })),
    ...(n ? [{ label: "إلغاء التحديد", icon: X, onSelect: only([]) }] : []),
  ];

  const remove = async () => {
    const by = new Map<string, number>();
    for (const i of chosen) by.set(i.client, (by.get(i.client) ?? 0) + 1);
    const top = [...by].sort((a, b) => b[1] - a[1]);
    const from = top.slice(0, 3).map(([id, c]) => `${clients.find((x) => x.id === id)?.name ?? "عميل"}${top.length > 1 ? ` (${fmtNum(c)})` : ""}`).join("، ");
    const done = chosen.filter((i) => i.done).length;
    const value = chosen.reduce((t, i) => t + i.price, 0);
    let r: Awaited<ReturnType<typeof deleteTasks>> | null = null;
    await confirm({
      title: `حذف ${countObj(n, "task")}؟`,
      text: `من: ${from}${top.length > 3 ? " وغيرهم" : ""}.${value > 0 ? ` قيمتها ${money(value)}.` : ""}${done ? ` منها ${count(done, "task")} سُلّمت بالفعل.` : ""} يُحذف معها ما سلّمه الموظفون فيها، والدفعات المرتبطة بها تبقى دفعات عامة.`,
      confirmLabel: `حذف ${countObj(n, "task")}`,
      run: async () => {
        r = await deleteTasks(chosen.map((i) => i.id)).catch(() => ({ n: 0, error: "تعذّر الاتصال. حدّث الصفحة لترى ما حُذف." }));
      },
    });
    const res = r as Awaited<ReturnType<typeof deleteTasks>> | null;
    if (!res) return;
    if (res.error) return toast(res.error, "bad");
    s.setOn(false);
    const { undo } = res;
    toast(`حُذفت ${count(res.n, "task")}`, "ok", undo && {
      label: "تراجع",
      ms: 12000,
      run: async () => {
        const e = await restoreTasks(undo).catch(() => "تعذّر الاتصال. لم تعد المهام.");
        toast(e ?? "عادت المهام كما كانت", e ? "bad" : "ok");
      },
    });
  };

  return (
    <div role="region" aria-label="المهام المحددة" className="no-print sticky bottom-[calc(env(safe-area-inset-bottom)+92px)] z-20 mt-4 animate-rise rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-pop)] md:px-4 lg:bottom-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <p className="min-w-0 flex-1 text-sm text-ink-2" aria-live="polite">
          {n ? <b className="text-[15px] text-ink">حُدِّدت {count(n, "task")}</b> : "اضغط على المهام لتحديدها"}
          {unseen > 0 && <span className="text-ink-3"> منها {fmtNum(unseen)} لم تُعرض بعد</span>}
        </p>
        <Menu label="تحديد سريع" className="btn btn-ghost btn-sm" items={quick}>
          تحديد سريع <ChevronDown className="size-4" aria-hidden />
        </Menu>
        <div className="flex w-full gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
          <button type="button" className="btn btn-secondary" disabled={!n} onClick={() => openForm({ kind: "transfer", picked: chosen, onMoved: () => s.setOn(false) })}>
            <ArrowLeftRight className="size-[18px]" aria-hidden /> نقل لعميل آخر
          </button>
          <button type="button" className="btn btn-danger" disabled={!n} onClick={remove}>
            <Trash2 className="size-[18px]" aria-hidden /> حذف
          </button>
        </div>
      </div>
    </div>
  );
}
