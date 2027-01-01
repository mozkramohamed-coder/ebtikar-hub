"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Images, Loader2, X } from "lucide-react";
import { setLogo } from "@/app/client-actions";
import { count } from "@/lib/plural";
import { normAr } from "@/lib/search";
import { useApp } from "../app-context";
import { Alert } from "../form";
import { LOGO_ERROR, shrinkLogo } from "../logo-picker";
import { toast } from "../toast";

interface Row {
  key: number;
  name: string;
  file: File;
  src: string;
  client: string;
  state: "" | "busy" | "done" | "error";
  error?: string;
}
let seq = 0;
const bare = (s: string) => normAr(s.replace(/\.[a-z0-9]+$/i, "").replace(/[-_.()]+/g, " ").replace(/\b(logo|final|copy|شعار|لوجو)\b/gi, " ")).replace(/\s+/g, "");

/** شعارات عدة عملاء مرة واحدة: كل صورة تُقترح لعميلها من اسم الملف، ويمكن تغيير الاختيار */
export function LogosForm({ onDone }: { onDone: () => void }) {
  const { clients } = useApp();
  const list = clients.filter((c) => !c.hidden);
  const [rows, setRows] = useState<Row[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const live = useRef(rows);
  live.current = rows;
  useEffect(() => () => live.current.forEach((r) => URL.revokeObjectURL(r.src)), []);

  const busy = rows.some((r) => r.state === "busy");
  const patch = (key: number, p: Partial<Row>) => setRows((x) => x.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setReading(true);
    setError("");
    const taken = new Set(rows.map((r) => r.client));
    const out: Row[] = [];
    let bad = 0;
    for (const f of [...files].slice(0, 60)) {
      const small = await shrinkLogo(f); // واحدة واحدة حتى لا تمتلئ ذاكرة الجوال
      if (!small) {
        bad++;
        continue;
      }
      const b = bare(f.name);
      const hit = b.length > 1 ? list.find((c) => !taken.has(c.id) && bare(c.name) === b) ?? list.find((c) => !taken.has(c.id) && (bare(c.name).includes(b) || b.includes(bare(c.name)))) : undefined;
      if (hit) taken.add(hit.id);
      out.push({ key: ++seq, name: f.name, file: small, src: URL.createObjectURL(small), client: hit?.id ?? "", state: "" });
    }
    setRows((x) => [...x, ...out]);
    setReading(false);
    if (bad) setError(bad === 1 && !out.length ? LOGO_ERROR : `تعذّرت قراءة ${count(bad, "file")}. جرّب PNG أو JPG.`);
  };

  const ready = rows.filter((r) => r.client && r.state !== "done");
  const twice = new Set(ready.map((r) => r.client)).size !== ready.length;

  const save = async () => {
    if (busy || !ready.length) return;
    if (twice) return setError("اخترت العميل نفسه لأكثر من صورة. غيّر أحد الاختيارين.");
    setError("");
    let ok = 0;
    for (const r of ready) {
      patch(r.key, { state: "busy", error: undefined });
      const fd = new FormData();
      fd.append("logo", r.file);
      const e = await setLogo(r.client, fd).catch(() => "تعذّر الاتصال.");
      if (!e) ok++;
      patch(r.key, e ? { state: "error", error: e } : { state: "done" });
    }
    if (ok) toast(`حُفظ ${count(ok, "logo")}`);
    if (ok === ready.length && ready.length === rows.filter((r) => r.state !== "done").length) onDone();
  };

  return (
    <div className="space-y-5">
      <p className="text-sm leading-7 text-ink-2">اختر صور الشعارات كلها معًا. إن كان اسم الملف هو اسم العميل اختير تلقائيًا، وإلا فاختره من القائمة.</p>
      <input ref={input} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="صور الشعارات" onChange={(e) => (void add(e.target.files), undefined)} />
      <button type="button" disabled={reading || busy} onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-line-2 px-4 py-6 text-center transition hover:border-[color:var(--color-b-400)] hover:bg-page disabled:opacity-60">
        {reading ? <Loader2 className="size-7 animate-spin text-b-600" aria-hidden /> : <Images className="size-7 text-b-600" aria-hidden />}
        <span className="font-bold">{reading ? "جارٍ تجهيز الصور…" : rows.length ? "إضافة صور أخرى" : "اختر الصور"}</span>
      </button>
      {error && <Alert tone="bad">{error}</Alert>}
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 rounded-2xl border border-line p-2.5" data-logo-row={r.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.src} alt="" width={56} height={56} className="size-14 shrink-0 rounded-xl border border-line bg-white object-contain p-1" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-right text-xs text-ink-3" dir="auto">
                  {r.name}
                </p>
                <select value={r.client} disabled={busy || r.state === "done"} aria-label={`عميل ${r.name}`} onChange={(e) => patch(r.key, { client: e.target.value, state: "", error: undefined })} className="field-input mt-1 h-10 text-sm">
                  <option value="">اختر العميل</option>
                  {list.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {r.error && <p className="mt-1 text-[13px] text-bad-ink">{r.error}</p>}
              </div>
              {r.state === "busy" ? (
                <Loader2 className="m-2.5 size-5 shrink-0 animate-spin text-b-600" aria-label="جارٍ الحفظ" />
              ) : r.state === "done" ? (
                <CheckCircle2 className="m-2.5 size-5 shrink-0 text-ok" aria-label="حُفظ" />
              ) : (
                <button type="button" className="icon-btn" disabled={busy} aria-label={`إزالة ${r.name}`} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}>
                  <X className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="sheet-footer">
        <button type="button" className="btn btn-primary w-full" disabled={busy || reading || !ready.length} onClick={() => void save()}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {ready.length ? `حفظ ${count(ready.length, "logo")}` : "حفظ الشعارات"}
        </button>
      </div>
    </div>
  );
}
