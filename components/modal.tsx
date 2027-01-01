"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";

const EXIT = 360;

/**
 * نافذة جانبية (على الكمبيوتر) / ورقة سفلية (على الجوال) مبنية على <dialog>:
 * تحبس التركيز، وتُغلق بـ Esc أو الضغط خارجها أو السحب لأسفل، وتسأل قبل تجاهل تغييرات غير محفوظة.
 */
export function Sheet({ open, title, onClosed, children }: { open: boolean; title: string; onClosed: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const drag = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (open && !ref.current?.open) {
      clearTimeout(timer.current);
      dirty.current = false;
      ref.current?.showModal();
      // نموذج فُتح لتعديل حقل بعينه يبدأ عنده
      ref.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
    }
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const close = () => {
    dirty.current = false;
    ref.current?.close();
  };
  const tryClose = async () => {
    if (!dirty.current || (await confirm({ title: "تجاهل التغييرات؟", text: "كتبت بيانات لم تُحفظ بعد. إن أغلقت النافذة ستفقدها.", confirmLabel: "تجاهل وإغلاق", cancelLabel: "متابعة الكتابة" }))) close();
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        void tryClose();
      }}
      onClose={(e) => {
        if (e.target !== ref.current) return;
        timer.current = setTimeout(onClosed, EXIT); // يبقى المحتوى ظاهرًا حتى تنتهي حركة الخروج
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) void tryClose();
      }}
      onInput={() => (dirty.current = true)}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-ink shadow-[var(--shadow-pop)] md:inset-y-0 md:end-0 md:start-auto md:h-dvh md:max-h-dvh md:w-[480px] md:rounded-none"
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col md:h-dvh md:max-h-dvh">
          <div
            className="shrink-0 touch-none border-b border-line md:touch-auto"
            onTouchStart={(e) => (drag.current = e.touches[0].clientY)}
            onTouchMove={(e) => {
              if (drag.current === null || !ref.current || window.innerWidth >= 768) return;
              const dy = Math.max(0, e.touches[0].clientY - drag.current);
              ref.current.style.transition = "none";
              ref.current.style.transform = `translateY(${dy}px)`;
            }}
            onTouchEnd={(e) => {
              if (drag.current === null || !ref.current || window.innerWidth >= 768) return;
              const dy = e.changedTouches[0].clientY - drag.current;
              drag.current = null;
              ref.current.style.transition = "";
              ref.current.style.transform = "";
              if (dy > 90) void tryClose();
            }}
          >
            <span className="mx-auto mt-2.5 block h-1 w-10 rounded-full bg-line-2 md:hidden" aria-hidden />
            <div className="flex items-center justify-between px-5 py-3 md:py-4">
              <h2 className="text-lg font-bold">{title}</h2>
              <button type="button" onClick={tryClose} className="icon-btn -me-2" aria-label="إغلاق">
                <X className="size-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5">{children(close)}</div>
        </div>
      )}
    </dialog>
  );
}

// ---------- التأكيد ----------
interface ConfirmReq {
  title: string;
  text: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** primary: تأكيد خطوة عادية، لا حذف */
  tone?: "danger" | "primary";
  /** يُنفَّذ والنافذة مفتوحة وعليها مؤشر انتظار */
  run?: () => Promise<unknown>;
}
let req: (ConfirmReq & { done: (v: boolean) => void }) | null = null;
const subs = new Set<() => void>();
const set = (r: typeof req) => {
  req = r;
  subs.forEach((f) => f());
};

/** await confirm({...}) من أي مكان. نافذة واحدة للتطبيق كله. */
export function confirm(r: ConfirmReq): Promise<boolean> {
  return new Promise((done) => set({ ...r, done }));
}

export function ConfirmHost() {
  const r = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => req,
    () => null,
  );
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (r && !ref.current?.open) ref.current?.showModal();
  }, [r]);
  const finish = (v: boolean) => {
    r?.done(v);
    ref.current?.close();
    setTimeout(() => req === r && set(null), EXIT);
  };
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) finish(false);
      }}
      onMouseDown={(e) => e.target === ref.current && !busy && finish(false)}
      className="modal m-auto w-[min(92vw,420px)] rounded-2xl bg-surface p-0 text-ink shadow-[var(--shadow-pop)]"
    >
      {r && (
        <div className="p-6">
          <h2 id="confirm-title" className="text-lg font-bold">
            {r.title}
          </h2>
          <p id="confirm-text" className="mt-2 text-sm leading-7 text-ink-2">
            {r.text}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <button type="button" className="btn btn-secondary" onClick={() => finish(false)} disabled={busy} autoFocus>
              {r.cancelLabel ?? "إلغاء"}
            </button>
            <button
              type="button"
              className={`btn ${r.tone === "primary" ? "btn-primary" : "btn-danger"}`}
              disabled={busy}
              onClick={async () => {
                if (r.run) {
                  setBusy(true);
                  await r.run().catch(() => {});
                  setBusy(false);
                }
                finish(true);
              }}
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {r.confirmLabel ?? "حذف"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
