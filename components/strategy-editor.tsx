"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, PencilLine, Plus, Target, Trash2, UploadCloud } from "lucide-react";
import { addStrategyFiles, prepareStrategyUpload, removeStrategyFile, saveStrategy } from "@/app/client-actions";
import { fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import { MAX_SECTION_BODY, MAX_SECTION_TITLE, MAX_SECTIONS, SECTION_IDEAS, type Strategy } from "@/lib/strategy";
import { fileProblem, MAX_FILES, type DeliveryFile } from "@/lib/work";
import { Alert } from "./form";
import { confirm } from "./modal";
import { StrategyDownload } from "./strategy-file";
import { FileList, StrategyView } from "./strategy-view";
import { toast } from "./toast";
import { Empty, Section } from "./ui";
import { put } from "./upload";

interface Draft {
  key: number;
  title: string;
  body: string;
}
let seq = 0;
const OFFLINE = "تعذّر الاتصال. ما كتبته ما زال هنا؛ حاول مرة أخرى.";
const hintOf = (title: string) => SECTION_IDEAS.find(([t]) => t === title)?.[1] ?? "اكتب هنا";

export function StrategyEditor({ clientId, strategy }: { clientId: string; strategy: Strategy }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = () => {
    setError("");
    setDirty(false);
    setDraft((strategy.sections.length ? strategy.sections : SECTION_IDEAS.map(([title]) => ({ title, body: "" }))).map((s) => ({ ...s, key: ++seq })));
  };
  const change = (f: (d: Draft[]) => Draft[]) => {
    setDraft((d) => d && f(d));
    setDirty(true);
  };
  const move = (i: number, by: number) =>
    change((d) => {
      const c = [...d];
      [c[i], c[i + by]] = [c[i + by], c[i]];
      return c;
    });

  const save = async () => {
    if (!draft || busy) return;
    if (draft.some((s) => s.body.trim() && !s.title.trim())) return setError("اكتب عنوانًا لكل قسم فيه نص.");
    setBusy(true);
    setError("");
    const e = await saveStrategy(clientId, draft.map(({ title, body }) => ({ title, body }))).catch(() => OFFLINE);
    setBusy(false);
    if (e) return setError(e);
    setDirty(false);
    setDraft(null);
    toast("تم حفظ الاستراتيجية");
    router.refresh();
  };

  if (draft)
    return (
      <Section title="تعديل الاستراتيجية" hint="القسم الذي تتركه فارغًا لا يُحفظ.">
        <div className="space-y-5">
          {draft.map((s, i) => (
            <div key={s.key} className="rounded-2xl border border-line p-3">
              <div className="flex items-center gap-1">
                <input
                  value={s.title}
                  maxLength={MAX_SECTION_TITLE}
                  aria-label={`عنوان القسم ${fmtNum(i + 1)}`}
                  placeholder="عنوان القسم"
                  onChange={(e) => change((d) => d.map((x) => (x.key === s.key ? { ...x, title: e.target.value } : x)))}
                  className="field-input h-10 min-w-0 flex-1 font-bold"
                />
                <button type="button" className="icon-btn !size-9" aria-label="نقل لأعلى" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" className="icon-btn !size-9" aria-label="نقل لأسفل" disabled={i === draft.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  className="icon-btn !size-9 hover:!text-bad-ink"
                  aria-label="حذف القسم"
                  onClick={async () => {
                    if (s.body.trim() && !(await confirm({ title: "حذف القسم؟", text: `سيُحذف «${s.title || "قسم بلا عنوان"}» وما فيه عند الحفظ.` }))) return;
                    change((d) => d.filter((x) => x.key !== s.key));
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <textarea
                value={s.body}
                maxLength={MAX_SECTION_BODY}
                rows={Math.min(12, Math.max(3, s.body.split("\n").length + 1))}
                aria-label={s.title || `نص القسم ${fmtNum(i + 1)}`}
                placeholder={hintOf(s.title)}
                onChange={(e) => change((d) => d.map((x) => (x.key === s.key ? { ...x, body: e.target.value } : x)))}
                className="field-input mt-2 h-auto py-2.5 leading-7"
              />
            </div>
          ))}
          {draft.length < MAX_SECTIONS && (
            <button type="button" className="btn btn-soft w-full" onClick={() => change((d) => [...d, { key: ++seq, title: "", body: "" }])}>
              <Plus className="size-[18px]" aria-hidden /> قسم جديد
            </button>
          )}
          {error && <Alert tone="bad">{error}</Alert>}
          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+72px)] flex gap-2 rounded-2xl border border-line bg-surface p-2.5 shadow-[var(--shadow-card)] lg:bottom-4">
            <button type="button" className="btn btn-primary flex-1" disabled={busy} onClick={() => void save()}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} حفظ الاستراتيجية
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={async () => {
                if (dirty && !(await confirm({ title: "تجاهل التغييرات؟", text: "كتبت تعديلات لم تُحفظ بعد.", confirmLabel: "تجاهل", cancelLabel: "متابعة الكتابة" }))) return;
                setDirty(false);
                setDraft(null);
              }}
            >
              إلغاء
            </button>
          </div>
        </div>
      </Section>
    );

  return (
    <div className="grid min-w-0 gap-5 md:gap-6">
      <Section
        flush
        title="الاستراتيجية"
        action={
          strategy.sections.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={edit}>
              <PencilLine className="size-4" aria-hidden /> تعديل
            </button>
          )
        }
      >
        {strategy.sections.length ? (
          <StrategyView sections={strategy.sections} files={[]} />
        ) : (
          <Empty
            icon={Target}
            title="لا استراتيجية مكتوبة بعد"
            text="اكتب الأهداف والجمهور وخطة المحتوى، أو ارفع ملف الاستراتيجية الجاهز."
            action={
              <button type="button" className="btn btn-primary" onClick={edit}>
                <PencilLine className="size-[18px]" aria-hidden /> كتابة الاستراتيجية
              </button>
            }
          />
        )}
      </Section>
      <Files clientId={clientId} files={strategy.files} />
    </div>
  );
}

function Files({ clientId, files }: { clientId: string; files: DeliveryFile[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [gone, setGone] = useState<string[]>([]);

  const upload = async (list: FileList | null) => {
    const picked = [...(list ?? [])];
    if (!picked.length || pct !== null) return;
    setError("");
    const problem = picked.map(fileProblem).find(Boolean);
    if (problem) return setError(problem);
    if (picked.length > MAX_FILES) return setError(`ارفع ${count(MAX_FILES, "file")} على الأكثر في المرة الواحدة.`);
    setPct(0);
    try {
      const r = await prepareStrategyUpload(clientId, picked.map((f) => ({ name: f.name, size: f.size })));
      if ("error" in r) return setError(r.error);
      const size = picked.reduce((a, f) => a + f.size, 0);
      const sent = picked.map(() => 0);
      const queue = picked.map((file, i) => ({ file, i }));
      const ok: { path: string; name: string }[] = [];
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          for (let j = queue.shift(); j; j = queue.shift()) {
            const { file, i } = j;
            const done = await put(r.slots[i].url, file, (p) => {
              sent[i] = (file.size * p) / 100;
              setPct(Math.round((sent.reduce((a, b) => a + b, 0) / size) * 100));
            });
            if (done) ok.push({ path: r.slots[i].path, name: file.name });
          }
        }),
      );
      const e = ok.length ? await addStrategyFiles(clientId, ok) : null;
      if (e) return setError(e);
      if (ok.length < picked.length) setError(`لم يكتمل رفع ${count(picked.length - ok.length, "file")}. تحقق من الشبكة وارفعه مرة أخرى.`);
      if (ok.length) toast(`رُفع ${count(ok.length, "file")}`);
      router.refresh();
    } catch {
      setError("تعذّر الاتصال. لم يكتمل الرفع؛ حاول مرة أخرى.");
    } finally {
      setPct(null);
    }
  };

  const shown = files.filter((f) => !gone.includes(f.path));
  return (
    <Section title="ملفات الاستراتيجية" hint="PDF أو عرض تقديمي أو صور، حتى ٥٠ ميجابايت للملف">
      <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-label="اختيار ملفات الاستراتيجية" onChange={(e) => (void upload(e.target.files), (e.target.value = ""))} />
      {shown.length > 0 && (
        <div className="mb-3">
          <FileList
            files={shown}
            action={(f) => (
              <>
                <StrategyDownload clientId={clientId} f={f} />
                <button
                  type="button"
                  className="icon-btn hover:!text-bad-ink"
                  aria-label={`حذف ${f.name}`}
                  onClick={async () => {
                    if (!(await confirm({ title: "حذف الملف؟", text: `سيُحذف «${f.name}» نهائيًا لدى كل من يراه.` }))) return;
                    setGone((x) => [...x, f.path]);
                    const e = await removeStrategyFile(clientId, f.path).catch(() => "تعذّر الاتصال. لم يُحذف الملف.");
                    if (e) {
                      setGone((x) => x.filter((p) => p !== f.path));
                      toast(e, "bad");
                    } else toast("حُذف الملف");
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </>
            )}
          />
        </div>
      )}
      <button type="button" disabled={pct !== null} onClick={() => input.current?.click()} className="relative flex min-h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-line-2 px-4 font-bold transition hover:border-[color:var(--color-b-400)] hover:bg-page">
        {pct === null ? <UploadCloud className="size-5 text-b-600" aria-hidden /> : <Loader2 className="size-5 animate-spin text-b-600" aria-hidden />}
        {pct === null ? "رفع ملفات" : <span className="num">جارٍ الرفع {fmtNum(pct)}٪</span>}
        {pct !== null && <span className="absolute inset-x-0 bottom-0 h-1 origin-right bg-b-600 transition-transform" style={{ transform: `scaleX(${pct / 100})` }} aria-hidden />}
      </button>
      {error && (
        <div className="mt-3">
          <Alert tone="bad">{error}</Alert>
        </div>
      )}
    </Section>
  );
}
