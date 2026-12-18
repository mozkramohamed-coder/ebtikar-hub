"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <AlertTriangle className="mx-auto size-10 text-warn" />
      <h1 className="mt-4 text-xl font-bold">{offline ? "لا يوجد اتصال بالإنترنت" : "حدث خطأ غير متوقع"}</h1>
      <p className="mt-2 text-ink-3">{offline ? "تحقق من الشبكة ثم حاول مرة أخرى." : "لم تُفقد أي بيانات محفوظة. حاول مرة أخرى، وإن تكرر الخطأ أعد تحميل الصفحة."}</p>
      {error.digest && <p className="mt-2 text-xs text-ink-3 num">رمز الخطأ: {error.digest}</p>}
      <button onClick={reset} className="btn btn-primary mt-6">
        <RotateCcw className="size-4" /> إعادة المحاولة
      </button>
    </div>
  );
}
