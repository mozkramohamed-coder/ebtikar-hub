"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useFormCtx } from "./form";
import { passwordStrength } from "@/lib/validation";

export function PasswordInput({ name, meter = false, autoComplete = "current-password", placeholder }: { name: string; meter?: boolean; autoComplete?: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const [caps, setCaps] = useState(false);
  const { errors, stamp } = useFormCtx();
  const s = passwordStrength(value);
  const labels = ["", "ضعيفة", "متوسطة", "قوية"];
  const colors = ["bg-surface-2", "bg-bad", "bg-warn", "bg-ok"];
  return (
    <div>
      <div className="relative">
        <input
          key={stamp}
          id={`f-${name}`}
          name={name}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          dir="ltr"
          className="field-input pe-11 text-right"
          aria-invalid={errors[name] ? true : undefined}
          aria-describedby={errors[name] ? `e-${name}` : undefined}
          onChange={(e) => setValue(e.target.value)}
          onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 end-0 grid w-11 place-items-center text-ink-3 hover:text-ink"
          aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
        >
          {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </div>
      {caps && <p className="mt-1.5 text-[13px] text-warn-ink">مفتاح الأحرف الكبيرة (Caps Lock) مفعّل.</p>}
      {meter && value && (
        <div className="mt-2" aria-live="polite">
          <div className="flex gap-1.5">
            {[1, 2, 3].map((i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= s ? colors[s] : "bg-surface-2"}`} />
            ))}
          </div>
          <p className="mt-1 text-[13px] text-ink-3">قوة كلمة المرور: {labels[s]}</p>
        </div>
      )}
    </div>
  );
}
