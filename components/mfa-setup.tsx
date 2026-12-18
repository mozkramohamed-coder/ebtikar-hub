"use client";

import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { mfaChanged } from "@/app/(auth)/actions";
import { OtpBoxes } from "@/app/(auth)/mfa/challenge";
import { Alert } from "./form";
import { toast } from "./toast";

export function MfaSetup() {
  const [factor, setFactor] = useState<{ id: string } | null | undefined>(undefined);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sb = supabaseBrowser();

  const load = async () => {
    const { data } = await sb.auth.mfa.listFactors();
    setFactor(data?.totp?.[0] ?? null);
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (factor === undefined) return <div className="h-24 animate-pulse rounded-xl bg-surface-2" />;

  if (factor)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 font-semibold text-ok-ink">
          <ShieldCheck className="size-5" /> التحقق بخطوتين مفعّل
        </span>
        <button
          className="btn btn-danger-ghost btn-sm ms-auto"
          disabled={busy}
          onClick={async () => {
            if (!confirm("إيقاف التحقق بخطوتين يقلل حماية حسابك. هل أنت متأكد؟")) return;
            setBusy(true);
            const { error } = await sb.auth.mfa.unenroll({ factorId: factor.id });
            setBusy(false);
            if (error) return toast("تعذّر الإيقاف. سجّل الدخول من جديد ثم حاول.", "bad");
            await mfaChanged(false);
            toast("تم إيقاف التحقق بخطوتين");
            load();
          }}
        >
          <ShieldOff className="size-4" /> إيقاف
        </button>
      </div>
    );

  if (!enroll)
    return (
      <div>
        <p className="mb-3 text-sm leading-7 text-ink-2">أضف طبقة حماية: بعد كلمة المرور يُطلب رمز من تطبيق مثل Google Authenticator أو Microsoft Authenticator.</p>
        <button
          className="btn btn-primary btn-sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Ebtikar ${Date.now()}` });
            setBusy(false);
            if (error || !data) return setErr("تعذّر البدء. حاول مرة أخرى.");
            setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
          }}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} تفعيل التحقق بخطوتين
        </button>
        {err && <p className="mt-2 text-sm text-bad-ink">{err}</p>}
      </div>
    );

  return (
    <div className="space-y-4">
      <ol className="space-y-1 text-sm leading-7 text-ink-2">
        <li>١. افتح تطبيق المصادقة واختر «إضافة حساب» ثم امسح الرمز.</li>
        <li>٢. اكتب الرمز المكوّن من ٦ أرقام الذي يظهر في التطبيق.</li>
      </ol>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={enroll.qr} alt="رمز QR للتحقق بخطوتين" width={168} height={168} className="rounded-xl border border-line bg-white p-2" />
        <div className="text-sm">
          <p className="text-ink-3">أو أدخل المفتاح يدويًا:</p>
          <code className="mt-1 block select-all break-all rounded-lg bg-surface-2 px-2 py-1 font-mono text-xs" dir="ltr">
            {enroll.secret}
          </code>
        </div>
      </div>
      {err && <Alert tone="bad">{err}</Alert>}
      <OtpBoxes
        disabled={busy}
        onComplete={async (code) => {
          setBusy(true);
          setErr(null);
          const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
          setBusy(false);
          if (error) return setErr("الرمز غير صحيح. اكتب الرمز الحالي من التطبيق.");
          await mfaChanged(true);
          toast("تم تفعيل التحقق بخطوتين ✓");
          setEnroll(null);
          load();
        }}
      />
      <button
        className="btn btn-ghost btn-sm"
        onClick={async () => {
          await sb.auth.mfa.unenroll({ factorId: enroll.id });
          setEnroll(null);
        }}
      >
        إلغاء
      </button>
    </div>
  );
}
