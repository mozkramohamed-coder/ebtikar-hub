"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { markRead } from "@/app/notify-actions";

export function NotificationItem({ n, when }: { n: { id: string; title: string; body: string | null; url: string | null; read_at: string | null; kind: string }; when: string }) {
  const [, start] = useTransition();
  const [read, setRead] = useOptimistic(!!n.read_at);
  return (
    <Link
      href={n.url ?? "/notifications"}
      onClick={() => {
        if (!read)
          start(async () => {
            setRead(true);
            await markRead(n.id);
          });
      }}
      className={`flex gap-3 px-4 py-3.5 transition hover:bg-page/60 ${read ? "" : "bg-b-50/50"}`}
    >
      <span className={`mt-2 size-2.5 shrink-0 rounded-full ${read ? "bg-transparent" : "bg-b-600"}`} aria-label={read ? undefined : "غير مقروء"} />
      <span className="min-w-0 flex-1">
        <span className={`block ${read ? "font-semibold text-ink-2" : "font-bold"}`}>{n.title}</span>
        {n.body && <span className="mt-0.5 block text-sm leading-6 text-ink-2">{n.body}</span>}
        <span className="mt-1 block text-xs text-ink-3">{when}</span>
      </span>
    </Link>
  );
}
