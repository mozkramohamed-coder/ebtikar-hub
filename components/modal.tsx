"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * نافذة جانبية (على الكمبيوتر) / ورقة سفلية (على الجوال) مبنية على <dialog>:
 * تحبس التركيز، وتُغلق بـ Esc أو الضغط خارجها.
 */
export function Drawer({
  trigger,
  title,
  children,
  openInitially = false,
  wide = false,
}: {
  trigger: (open: () => void) => ReactNode;
  title: string;
  children: (close: () => void) => ReactNode;
  openInitially?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(false);
  const open = () => {
    setMounted(true);
    requestAnimationFrame(() => ref.current?.showModal());
  };
  const close = () => {
    ref.current?.close();
  };
  useEffect(() => {
    if (openInitially) open();
  }, [openInitially]);
  return (
    <>
      {trigger(open)}
      <dialog
        ref={ref}
        onClose={() => setMounted(false)}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-navy/45 open:animate-rise md:me-0 md:ms-auto md:mt-0 md:h-dvh md:max-h-dvh md:rounded-none ${wide ? "md:w-[560px]" : "md:w-[480px]"}`}
      >
        {mounted && (
          <div className="flex max-h-[92dvh] flex-col md:h-dvh md:max-h-dvh">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-lg font-bold">{title}</h2>
              <button onClick={close} className="grid size-10 place-items-center rounded-xl text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="إغلاق">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">{children(close)}</div>
          </div>
        )}
      </dialog>
    </>
  );
}

/** تأكيد قبل الحذف */
export function Confirm({
  trigger,
  title,
  text,
  confirmLabel = "حذف",
  onConfirm,
}: {
  trigger: (open: () => void) => ReactNode;
  title: string;
  text: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      {trigger(() => ref.current?.showModal())}
      <dialog ref={ref} className="m-auto w-[min(92vw,420px)] rounded-2xl bg-surface p-6 text-ink shadow-[var(--shadow-pop)] backdrop:bg-navy/45 open:animate-rise">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-7 text-ink-2">{text}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn btn-secondary btn-sm" onClick={() => ref.current?.close()} disabled={busy}>
            إلغاء
          </button>
          <button
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
              ref.current?.close();
            }}
          >
            {busy ? "جارٍ الحذف…" : confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
