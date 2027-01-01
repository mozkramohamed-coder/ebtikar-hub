"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, ListChecks, Loader2, Package, Plus, Search, Users, type LucideIcon } from "lucide-react";
import { matches } from "@/lib/search";
import type { Task } from "@/lib/types";
import { useApp } from "./app-context";
import { openForm } from "./form-host";
import { ALL_PAGES, QUICK_ADD } from "./nav-items";

interface Hit {
  key: string;
  group: string;
  title: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void;
}
interface Remote {
  q: string;
  tasks: { id: string; title: string; hint: string; item: Task }[];
  packages: { id: string; title: string; hint: string; client: string }[];
}
const EMPTY: Remote = { q: "", tasks: [], packages: [] };

export const openPalette = () => window.dispatchEvent(new Event("eb:palette"));

/** بحث وأوامر سريعة من أي صفحة: Ctrl+K أو زر البحث */
export function Palette() {
  const router = useRouter();
  const { clients, acc } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<Remote>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);

  useEffect(() => {
    const show = () => {
      if (ref.current?.open) return;
      setQ("");
      setRemote(EMPTY);
      setSel(0);
      setOpen(true);
      ref.current?.showModal();
    };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
        e.preventDefault();
        if (ref.current?.open) ref.current.close();
        else if (!document.querySelector("dialog[open]")) show();
      }
    };
    window.addEventListener("eb:palette", show);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("eb:palette", show);
      window.removeEventListener("keydown", key);
    };
  }, []);

  // المهام والباقات من الخادم بعد ٣٠٠ مللي ثانية، والطلب الأقدم يُلغى
  useEffect(() => {
    if (!open || !q.trim()) {
      setRemote(EMPTY);
      setBusy(false);
      return;
    }
    const ac = new AbortController();
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ac.signal });
        setRemote(r.ok ? { q: q.trim(), ...(await r.json()) } : EMPTY);
        setBusy(false);
      } catch {
        if (!ac.signal.aborted) setBusy(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q, open]);

  const hits = useMemo<Hit[]>(() => {
    const go = (href: string) => () => router.push(href);
    const has = (s: string) => !q.trim() || matches(s, q);
    // نتائج الطلب السابق تبقى أثناء الكتابة، لكن ما يطابق النص الحالي فقط؛ وإلا فتح Enter نتيجة لا تخصه
    const live = (x: { title: string; hint: string }) => remote.q === q.trim() || has(`${x.title} ${x.hint}`);
    return [
      ...(q.trim() ? clients.filter((c) => has(c.name)).slice(0, 6).map((c) => ({ key: `c${c.id}`, group: "العملاء", title: c.name, hint: c.hidden ? "مؤرشف" : undefined, icon: Users, run: go(`/clients/${c.id}`) })) : []),
      ...remote.tasks.filter(live).map((t) => ({ key: `t${t.id}`, group: "المهام", title: t.title, hint: t.hint, icon: ListChecks, run: () => openForm({ kind: "task", item: t.item }) })),
      ...remote.packages.filter(live).map((k) => ({ key: `k${k.id}`, group: "الباقات", title: k.title, hint: k.hint, icon: Package, run: go(`/clients/${k.client}`) })),
      ...QUICK_ADD.filter((a) => (acc || !a.acc) && has(`${a.label} إضافة${a.href ? " إكسل ملف مجمعة" : ""}`)).map((a) => ({ key: `a${a.label}`, group: "إضافة سريعة", title: a.label, icon: Plus, run: a.kind ? () => openForm({ kind: a.kind }) : go(a.href) })),
      ...ALL_PAGES.filter((p) => has(p.label)).map((p) => ({ key: p.href, group: "الصفحات", title: p.label, icon: p.icon, run: go(p.href) })),
    ];
  }, [q, remote, clients, router, acc]);
  const at = Math.min(sel, Math.max(0, hits.length - 1));

  const pick = (h?: Hit) => {
    if (!h) return;
    ref.current?.close();
    h.run();
  };
  const step = (d: number) => {
    if (!hits.length) return;
    const n = (at + d + hits.length) % hits.length;
    setSel(n);
    requestAnimationFrame(() => list.current?.querySelector(`[data-i="${n}"]`)?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <dialog
      ref={ref}
      aria-label="البحث السريع"
      onClose={() => setTimeout(() => setOpen(false), 300)}
      onMouseDown={(e) => e.target === ref.current && ref.current?.close()}
      className="modal mx-auto mt-[max(env(safe-area-inset-top),10vh)] mb-auto w-[min(94vw,600px)] overflow-hidden rounded-2xl bg-surface p-0 text-ink shadow-[var(--shadow-pop)]"
    >
      {open && (
        <div className="flex max-h-[70dvh] flex-col">
          <div className="flex items-center gap-3 border-b border-line px-4">
            {busy ? <Loader2 className="size-5 shrink-0 animate-spin text-ink-3" aria-hidden /> : <Search className="size-5 shrink-0 text-ink-3" aria-hidden />}
            <input
              autoFocus
              value={q}
              onChange={(e) => (setQ(e.target.value), setSel(0))}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") step(1);
                else if (e.key === "ArrowUp") step(-1);
                else if (e.key === "Enter") pick(hits[at]);
                else return;
                e.preventDefault();
              }}
              placeholder="ابحث عن عميل أو مهمة أو صفحة…"
              aria-label="ابحث عن عميل أو مهمة أو صفحة"
              role="combobox"
              aria-expanded
              aria-controls="palette-list"
              aria-activedescendant={hits[at] ? `p-${at}` : undefined}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-3"
            />
            <button type="button" className="rounded-md border border-line-2 px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-surface-2" onClick={() => ref.current?.close()}>
              إغلاق
            </button>
          </div>
          <div ref={list} id="palette-list" role="listbox" aria-label="النتائج" className="overflow-y-auto overscroll-contain p-2">
            {hits.map((h, i) => {
              const Icon = h.icon;
              return (
                <div key={h.key}>
                  {h.group !== hits[i - 1]?.group && <p className="px-3 pb-1 pt-3 text-xs font-bold text-ink-3 first:pt-1">{h.group}</p>}
                  <div
                    id={`p-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === at}
                    onMouseMove={() => i !== at && setSel(i)}
                    onClick={() => pick(h)}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${i === at ? "bg-b-50 text-b-700" : ""}`}
                  >
                    <Icon className="size-[18px] shrink-0 text-ink-3" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{h.title}</span>
                      {h.hint && <span className="block truncate text-[13px] text-ink-3">{h.hint}</span>}
                    </span>
                    {i === at && <CornerDownLeft className="size-4 shrink-0 max-lg:hidden" aria-hidden />}
                  </div>
                </div>
              );
            })}
            {!hits.length && !busy && <p className="px-3 py-10 text-center text-sm text-ink-3">لا نتائج لـ «{q}»</p>}
          </div>
        </div>
      )}
    </dialog>
  );
}
