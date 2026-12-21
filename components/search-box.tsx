"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { useProgress } from "./progress-bar";

/**
 * بحث فوري الكتابة: الحقل يستجيب مباشرة، والطلب يُرسل بعد ٣٠٠ مللي ثانية من التوقف.
 * التنقل الأحدث يلغي الأقدم تلقائيًا، فلا تظهر نتيجة قديمة فوق جديدة.
 */
export function SearchBox({ placeholder = "ابحث…", param = "q" }: { placeholder?: string; param?: string }) {
  const router = useRouter();
  const path = usePathname();
  const url = useSearchParams().get(param) ?? "";
  const [value, setValue] = useState(url);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sent = useRef(url);
  useProgress(pending);

  useEffect(() => () => clearTimeout(timer.current), []);
  // تغيّر الرابط من مكان آخر (رجوع أو رابط القائمة): الحقل يتبعه
  useEffect(() => {
    if (url !== sent.current) {
      sent.current = url;
      setValue(url);
    }
  }, [url]);

  const push = (v: string) => {
    const q = new URLSearchParams(window.location.search);
    sent.current = v.trim();
    if (v.trim()) q.set(param, v.trim());
    else q.delete(param);
    q.delete("limit");
    start(() => router.replace(`${path}?${q.toString()}`, { scroll: false }));
  };

  return (
    <div className="relative w-full sm:w-80">
      <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-[18px] text-ink-3" aria-hidden />
      <input
        type="search"
        enterKeyHint="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field-input ps-10 pe-10"
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => push(v), 300);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            clearTimeout(timer.current);
            push(value);
          }
        }}
      />
      <span className="absolute inset-y-0 end-2 my-auto grid size-7 place-items-center">
        {pending ? (
          <Loader2 className="size-4 animate-spin text-ink-3" aria-label="جارٍ البحث" />
        ) : value ? (
          <button
            type="button"
            className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-surface-2"
            aria-label="مسح البحث"
            onClick={() => {
              setValue("");
              clearTimeout(timer.current);
              push("");
            }}
          >
            <X className="size-4" />
          </button>
        ) : null}
      </span>
    </div>
  );
}
