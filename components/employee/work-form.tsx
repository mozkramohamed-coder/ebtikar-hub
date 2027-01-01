"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, FileText, Loader2, Play, Send, UploadCloud, X } from "lucide-react";
import { prepareUpload, startTask, submitWork } from "@/app/(employee)/my/actions";
import { count } from "@/lib/plural";
import { fmtNum } from "@/lib/format";
import { fileProblem, fmtSize, MAX_FILES, normUrl } from "@/lib/work";
import { Alert } from "../form";
import { toast } from "../toast";

export function StartButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn btn-secondary w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const e = await startTask(id).catch(() => "تعذّر الاتصال. حاول مرة أخرى.");
          toast(e ?? "بالتوفيق! أصبحت المهمة قيد التنفيذ", e ? "bad" : "ok");
        })
      }
    >
      {pending ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Play className="size-[18px]" aria-hidden />} بدأت العمل على المهمة
    </button>
  );
}

interface Item {
  key: number;
  file: File;
  /** نسبة الرفع ٠–١٠٠ */
  done: number;
  /** وصل إلى التخزين؛ لا يُرفع مرة أخرى عند إعادة المحاولة */
  path?: string;
}
let seq = 0;

/** رفع مباشر من المتصفح إلى التخزين مع نسبة التقدم */
function put(url: string, file: File, onProgress: (p: number) => void): Promise<boolean> {
  return new Promise((done) => {
    const x = new XMLHttpRequest();
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    x.open("PUT", url);
    x.setRequestHeader("x-upsert", "false");
    x.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => done(x.status >= 200 && x.status < 300);
    x.onerror = x.onabort = () => done(false);
    x.send(body);
  });
}

export function WorkForm({ taskId, again }: { taskId: string; again: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [urlError, setUrlError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /** نفس المعرّف عند إعادة المحاولة، فلا يُسجَّل التسليم مرتين لو انقطعت الشبكة بعد وصوله */
  const id = useRef("");

  const dirty = busy || items.length > 0 || !!note.trim() || !!url.trim();
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const add = (list: FileList | null) => {
    if (!list?.length || busy) return;
    const fresh = [...list].filter((f) => !items.some((x) => x.file.name === f.name && x.file.size === f.size && x.file.lastModified === f.lastModified));
    const ok = fresh.filter((f) => !fileProblem(f));
    const problem = fresh.map(fileProblem).find(Boolean);
    const room = MAX_FILES - items.length;
    setItems((x) => [...x, ...ok.slice(0, room).map((file) => ({ key: ++seq, file, done: 0 }))]);
    setError(problem ?? (ok.length > room ? `الحد الأقصى ${count(MAX_FILES, "file")} في المرة الواحدة. اضغط الملفات في ملف ZIP.` : ""));
  };
  const patch = (key: number, p: Partial<Item>) => setItems((x) => x.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const send = async () => {
    if (busy) return;
    setError("");
    if (url.trim() && !normUrl(url)) return setUrlError("الرابط غير صحيح. مثال: https://drive.google.com/…");
    if (!items.length && !url.trim() && !note.trim()) return setError("أرفق ملفًا أو رابطًا، أو اكتب ما أنجزته.");
    setBusy(true);
    try {
      const paths = new Map(items.filter((i) => i.path).map((i) => [i.key, i.path!]));
      const todo = items.filter((i) => !i.path);
      if (todo.length) {
        const r = await prepareUpload(taskId, todo.map((i) => ({ name: i.file.name, size: i.file.size })));
        if ("error" in r) return setError(r.error);
        const queue = todo.map((i, n) => ({ i, slot: r.slots[n] }));
        // ثلاثة ملفات معًا على الأكثر: أسرع من واحد واحد، ولا يخنق شبكة الجوال
        await Promise.all(
          Array.from({ length: 3 }, async () => {
            for (let j = queue.shift(); j; j = queue.shift()) {
              const { i, slot } = j;
              if (await put(slot.url, i.file, (done) => patch(i.key, { done }))) {
                paths.set(i.key, slot.path);
                patch(i.key, { path: slot.path, done: 100 });
              } else patch(i.key, { done: 0 });
            }
          }),
        );
        const failed = todo.filter((i) => !paths.has(i.key)).length;
        if (failed) return setError(`لم يكتمل رفع ${count(failed, "file")}. تحقق من الشبكة واضغط «تسليم» مرة أخرى؛ ما رُفع لن يُرفع من جديد.`);
      }
      id.current ||= crypto.randomUUID();
      const r = await submitWork(taskId, { id: id.current, note, url, files: items.map((i) => ({ path: paths.get(i.key)!, name: i.file.name })) });
      if (r.error) return setError(r.error);
      id.current = "";
      setItems([]);
      setUrl("");
      setNote("");
      toast("وصل تسليمك، وهو الآن قيد المراجعة");
      router.refresh();
    } catch {
      setError("تعذّر الاتصال. ما كتبته وملفاتك ما زالت هنا؛ تحقق من الشبكة وحاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div>
        <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-label="اختيار ملفات" onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            add(e.dataTransfer.files);
          }}
          className={`flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition disabled:opacity-60 ${over ? "border-[color:var(--color-b-500)] bg-b-50" : "border-line-2 hover:border-[color:var(--color-b-400)] hover:bg-page"}`}
        >
          <UploadCloud className="size-7 text-b-600" aria-hidden />
          <span className="font-bold">{items.length ? "إضافة ملفات أخرى" : "اختر ملفات العمل"}</span>
          <span className="text-[13px] text-ink-3">حتى ٥٠ ميجابايت للملف الواحد</span>
        </button>
        {items.length > 0 && (
          <ul className="mt-2.5 space-y-1.5">
            {items.map((i) => (
              <li key={i.key} className="relative flex min-h-12 items-center gap-2.5 overflow-hidden rounded-xl bg-page ps-3 pe-1.5">
                {i.path ? <CheckCircle2 className="size-[18px] shrink-0 text-ok" aria-label="رُفع" /> : <FileText className="size-[18px] shrink-0 text-b-600" aria-hidden />}
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block truncate text-right text-sm font-semibold" dir="auto">
                    {i.file.name}
                  </span>
                  <span className="num block text-xs text-ink-3">{busy && !i.path && i.done > 0 ? `${fmtNum(i.done)}٪` : fmtSize(i.file.size)}</span>
                </span>
                {!busy && (
                  <button type="button" className="icon-btn" aria-label={`إزالة ${i.file.name}`} onClick={() => setItems((x) => x.filter((y) => y.key !== i.key))}>
                    <X className="size-4" />
                  </button>
                )}
                {busy && !i.path && <span className="absolute inset-x-0 bottom-0 h-1 origin-right bg-b-600 transition-transform" style={{ transform: `scaleX(${i.done / 100})` }} aria-hidden />}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <label htmlFor="w-url" className="mb-1.5 block text-sm font-semibold">
          رابط العمل
        </label>
        <input
          id="w-url"
          type="url"
          inputMode="url"
          dir="ltr"
          maxLength={2000}
          value={url}
          disabled={busy}
          aria-invalid={urlError ? true : undefined}
          aria-describedby={urlError ? "w-url-e" : undefined}
          onChange={(e) => (setUrl(e.target.value), setUrlError(""))}
          onBlur={() => url.trim() && !normUrl(url) && setUrlError("الرابط غير صحيح. مثال: https://drive.google.com/…")}
          className="field-input text-right"
          placeholder="https://drive.google.com/…"
        />
        {urlError ? (
          <p id="w-url-e" role="alert" className="mt-1.5 text-[13px] text-bad-ink">
            {urlError}
          </p>
        ) : (
          <p className="mt-1.5 text-[13px] text-ink-3">للملفات الكبيرة على Google Drive أو غيره.</p>
        )}
      </div>
      <div>
        <label htmlFor="w-note" className="mb-1.5 block text-sm font-semibold">
          ملاحظة
        </label>
        <textarea id="w-note" rows={3} maxLength={2000} value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} className="field-input h-auto py-2.5 leading-7" placeholder="ما أنجزته، أو سؤال عن المهمة" />
      </div>
      {error && !busy && <Alert tone="bad">{error}</Alert>}
      <button type="submit" className="btn btn-primary h-12 w-full" disabled={busy} aria-busy={busy}>
        {busy ? (
          <>
            <Loader2 className="size-[18px] animate-spin" aria-hidden /> {items.some((i) => !i.path) ? "جارٍ رفع الملفات…" : "جارٍ التسليم…"}
          </>
        ) : (
          <>
            <Send className="size-[18px]" aria-hidden /> {again ? "تسليم مرة أخرى" : "تسليم المهمة"}
          </>
        )}
      </button>
    </form>
  );
}
