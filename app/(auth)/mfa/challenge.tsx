"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Alert } from "@/components/form";
import { normDigits } from "@/lib/validation";

export function OtpBoxes({ onComplete, disabled }: { onComplete: (code: string) => void; disabled?: boolean }) {
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, v: string) => {
    const clean = normDigits(v).replace(/\D/g, "");
    if (clean.length > 1) {
      // لصق الكود كاملًا
      const next = clean.slice(0, 6).padEnd(6, " ").split("").map((c) => c.trim());
      setDigits(next);
      refs.current[Math.min(clean.length, 5)]?.focus();
      if (clean.length >= 6) onComplete(clean.slice(0, 6));
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < 5) refs.current[i + 1]?.focus();
    if (next.every((d) => d)) onComplete(next.join(""));
  };
  return (
    <div className="flex justify-center gap-2" dir="ltr">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`الرقم ${i + 1}`}
          className="field-input h-14 w-12 text-center text-xl font-bold"
          onChange={(e) => set(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d && i > 0) refs.current[i - 1]?.focus();
          }}
          autoFocus={i === 0}
        />
      ))}
    </div>
  );
}

export function MfaChallenge() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser()
      .auth.mfa.listFactors()
      .then(({ data }) => setFactorId(data?.totp?.[0]?.id ?? null));
  }, []);

  const verify = async (code: string) => {
    if (!factorId) return;
    setBusy(true);
    setErr(null);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) {
      setErr(error.status === 429 ? "محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا." : "الرمز غير صحيح أو انتهت صلاحيته. اكتب الرمز الحالي من التطبيق.");
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="text-center">
      <span className="mx-auto mb-6 grid size-20 place-items-center rounded-3xl bg-b-50 text-b-600">
        <ShieldCheck className="size-9" aria-hidden />
      </span>
      <h1 className="text-[28px] font-bold">التحقق بخطوتين</h1>
      <p className="mb-8 mt-2 leading-7 text-ink-2">اكتب الرمز المكوّن من ٦ أرقام من تطبيق المصادقة (Google Authenticator أو غيره).</p>
      {err && <Alert tone="bad">{err}</Alert>}
      <OtpBoxes onComplete={verify} disabled={busy || !factorId} />
      {busy && (
        <p className="mt-4 flex items-center justify-center gap-2 text-sm text-ink-2">
          <Loader2 className="size-4 animate-spin" /> جارٍ التحقق…
        </p>
      )}
      <form action="/auth/signout" method="post" className="mt-8">
        <button className="text-sm font-semibold text-b-700 hover:underline">تسجيل الخروج والدخول بحساب آخر</button>
      </form>
    </div>
  );
}
