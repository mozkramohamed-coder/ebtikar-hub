"use client";

import { unstable_rethrow } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "./toast";
import type { ActionState } from "@/app/actions";
import { SCHEMAS, fieldErrors, formObject, type FieldErrors, type SchemaName } from "@/lib/validation";

interface FormCtx {
  errors: FieldErrors;
  values?: Record<string, string>;
  touch: (name: string) => void;
  stamp?: number;
  pending: boolean;
}
const Ctx = createContext<FormCtx>({ errors: {}, touch: () => {}, pending: false });

/**
 * نموذج يُرسل لـ Server Action مع تحقق فوري على الجهاز بنفس قواعد الخادم:
 * - يظهر الخطأ عند مغادرة الحقل، ويُعاد فحصه أثناء الكتابة.
 * - عند الإرسال يُفحص كل شيء؛ والخادم يعيد الفحص دائمًا.
 * - لو انقطع الاتصال تبقى البيانات المكتوبة كما هي مع رسالة واضحة.
 */
export function ActionForm({
  action,
  schema,
  children,
  className,
  onSuccess,
  resetOnSuccess,
  successToast = false,
  id,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  schema?: SchemaName;
  children: ReactNode;
  className?: string;
  onSuccess?: (s: ActionState) => void;
  resetOnSuccess?: boolean;
  /** يعرض رسالة النجاح عائمة بدل إضافتها أعلى النموذج */
  successToast?: boolean;
  id?: string;
}) {
  const reset = resetOnSuccess ?? !onSuccess; // النافذة التي ستُغلق لا تُفرَّغ أمام المستخدم
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    try {
      return await action(prev, fd);
    } catch (e) {
      unstable_rethrow(e); // التحويل لصفحة أخرى ليس خطأ
      return { ok: false, message: "تعذّر الاتصال بالخادم. بياناتك ما زالت هنا؛ تحقق من الشبكة ثم أعد المحاولة." };
    }
  }, {});
  const [local, setLocal] = useState<FieldErrors>({});
  const [server, setServer] = useState<FieldErrors>({});
  const touched = useRef(new Set<string>());
  const ref = useRef<HTMLFormElement>(null);

  const check = (all = false): FieldErrors => {
    if (!schema || !ref.current) return {};
    const r = SCHEMAS[schema].safeParse(formObject(new FormData(ref.current)));
    const errs = r.success ? {} : fieldErrors(r.error);
    const shown: FieldErrors = {};
    for (const [k, v] of Object.entries(errs)) if (all || touched.current.has(k)) shown[k] = v;
    setLocal(shown);
    return errs;
  };

  useEffect(() => {
    if (state.ok && state.stamp) {
      if (reset) ref.current?.reset();
      touched.current.clear();
      setLocal({});
      setServer({});
      if (successToast) toast(state.message ?? "تم الحفظ");
      onSuccess?.(state);
    } else {
      setServer(state.errors ?? {});
      for (const k of Object.keys(state.errors ?? {})) touched.current.add(k);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // خطأ الخادم يبقى ظاهرًا حتى يعدّل المستخدم الحقل؛ بعدها يحكم الفحص المحلي
  const errors = { ...server, ...local };
  const edited = (n: string) =>
    setServer((s) => {
      if (!(n in s)) return s;
      const c = { ...s };
      delete c[n];
      return c;
    });

  return (
    <Ctx.Provider value={{ errors, values: state.ok ? undefined : state.values, touch: (n) => (touched.current.add(n), check()), stamp: state.stamp, pending }}>
      <form
        id={id}
        ref={ref}
        action={formAction}
        noValidate
        className={className}
        onBlur={(e) => {
          const n = (e.target as unknown as HTMLInputElement).name;
          if (n) {
            touched.current.add(n);
            check();
          }
        }}
        onInput={(e) => {
          const n = (e.target as unknown as HTMLInputElement).name;
          if (!n) return;
          edited(n);
          if (touched.current.has(n)) check();
        }}
        onSubmit={(e) => {
          e.preventDefault(); // الإرسال يدوي: يمنع React من تفريغ الحقول إذا رفض الخادم
          if (pending) return;
          const errs = check(true);
          if (Object.keys(errs).length) {
            for (const k of Object.keys(errs)) touched.current.add(k);
            const first = ref.current?.querySelector<HTMLElement>(`[name="${Object.keys(errs)[0]}"]`);
            first?.focus();
            first?.scrollIntoView({ block: "center", behavior: "smooth" });
            return;
          }
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}
      >
        {state.message && !state.ok && !pending && <Alert tone="bad">{state.message}</Alert>}
        {state.message && state.ok && !onSuccess && !successToast && <Alert tone="ok">{state.message}</Alert>}
        {children}
      </form>
    </Ctx.Provider>
  );
}

export const useFormCtx = () => useContext(Ctx);

export function Alert({ tone, children }: { tone: "ok" | "bad" | "info"; children: ReactNode }) {
  const cls = tone === "ok" ? "bg-ok-bg text-ok-ink" : tone === "bad" ? "bg-bad-bg text-bad-ink" : "bg-b-50 text-b-800";
  const Icon = tone === "ok" ? CheckCircle2 : AlertCircle;
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`mb-4 flex items-start gap-2 rounded-xl px-3.5 animate-rise py-3 text-sm leading-6 ${cls}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** حقل مع عنوان ورسالة خطأ ونص مساعد. الحقل نفسه يُمرَّر كـ children أو يُبنى من props. */
export function Field({
  name,
  label,
  required,
  hint,
  children,
  className,
}: {
  name: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { errors } = useFormCtx();
  const err = errors[name]?.trim();
  return (
    <div className={className}>
      {label && <label htmlFor={`f-${name}`} className="mb-1.5 block text-sm font-semibold text-ink">
        {label}
        {required && <span className="ms-1 text-bad" aria-hidden>*</span>}
      </label>}
      {children}
      {err ? (
        <p id={`e-${name}`} role="alert" className="mt-1.5 flex items-center gap-1 text-[13px] text-bad-ink animate-fade">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden />
          {err}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { name: string };

export function Input({ name, defaultValue, ...rest }: InputProps) {
  const { errors, values, stamp } = useFormCtx();
  const v = values?.[name] ?? defaultValue;
  return (
    <input
      key={`${name}-${stamp ?? 0}-${values ? "v" : "d"}`}
      id={`f-${name}`}
      name={name}
      defaultValue={v as string}
      aria-invalid={errors[name] ? true : undefined}
      aria-describedby={errors[name] ? `e-${name}` : undefined}
      className="field-input"
      {...rest}
    />
  );
}

export function Textarea({ name, defaultValue, rows = 3, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { name: string }) {
  const { errors, values, stamp } = useFormCtx();
  return (
    <textarea
      key={`${name}-${stamp ?? 0}-${values ? "v" : "d"}`}
      id={`f-${name}`}
      name={name}
      rows={rows}
      defaultValue={(values?.[name] ?? defaultValue) as string}
      aria-invalid={errors[name] ? true : undefined}
      className="field-input h-auto py-2.5 leading-7"
      {...rest}
    />
  );
}

export function Select({
  name,
  defaultValue,
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement> & { name: string }) {
  const { errors, values, stamp } = useFormCtx();
  return (
    <select
      key={`${name}-${stamp ?? 0}-${values ? "v" : "d"}`}
      id={`f-${name}`}
      name={name}
      defaultValue={(values?.[name] ?? defaultValue) as string}
      aria-invalid={errors[name] ? true : undefined}
      className="field-input"
      {...rest}
    >
      {children}
    </select>
  );
}

export function Submit({ children, className = "btn btn-primary", pendingText = "جارٍ الحفظ…" }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormCtx();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}
