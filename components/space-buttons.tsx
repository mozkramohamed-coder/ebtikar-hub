"use client";

import { useState, useTransition } from "react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { answerInvite, switchSpace } from "@/app/join/actions";
import { Alert } from "./form";

const OFFLINE = "تعذّر الاتصال. لم يتغير شيء.";

/** ينفّذ الإجراء ويعرض خطأه في مكانه؛ النجاح ينقل إلى الصفحة التالية */
function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (f: () => Promise<string | null>) => {
    if (pending) return;
    setError("");
    start(async () => {
      // التحويل بعد النجاح يُرمى استثناءً من Next، فلا نبتلعه إلا عند انقطاع الشبكة
      const e = await f().catch((x: unknown) => {
        if (x && typeof x === "object" && "digest" in x) throw x;
        return OFFLINE;
      });
      if (e) setError(e);
    });
  };
  return { pending, error, run };
}

export function InviteButtons() {
  const { pending, error, run } = useRun();
  return (
    <div className="space-y-3">
      {error && <Alert tone="bad">{error}</Alert>}
      <button type="button" className="btn btn-primary w-full" disabled={pending} onClick={() => run(() => answerInvite(true))}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} انضمام
      </button>
      <button type="button" className="btn btn-ghost w-full" disabled={pending} onClick={() => run(() => answerInvite(false))}>
        رفض الدعوة
      </button>
    </div>
  );
}

export function SwitchButton({ to, next, className = "btn btn-secondary", children }: { to: "team" | "own"; next?: string; className?: string; children: React.ReactNode }) {
  const { pending, error, run } = useRun();
  return (
    <>
      <button type="button" className={className} disabled={pending} onClick={() => run(() => switchSpace(to, next))}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowLeftRight className="size-4" aria-hidden />} {children}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-bad-ink">
          {error}
        </p>
      )}
    </>
  );
}
