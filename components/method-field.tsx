"use client";

import { METHOD_LABELS } from "@/lib/constants";
import type { Method } from "@/lib/types";
import { Field } from "./form";

/** اختيار طريقة الدفع، بالشكل نفسه في كل النماذج */
export function MethodField({ name = "method", label = "طريقة الدفع", value = "cash", labels = METHOD_LABELS }: { name?: string; label?: string; value?: Method | ""; labels?: Record<Method, string> }) {
  return (
    <Field name={name} label={label} required>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={label}>
        {Object.entries(labels).map(([k, v]) => (
          <label key={k} className="option">
            <input type="radio" name={name} value={k} defaultChecked={value === k} className="sr-only" />
            {v}
          </label>
        ))}
      </div>
    </Field>
  );
}
