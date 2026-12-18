"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowUp, RotateCcw, Square, Trash2 } from "lucide-react";
import { Mark } from "./ui";

type Msg = { role: "user" | "assistant"; content: string; error?: boolean };

const SUGGESTIONS = [
  "ما ملخص وضعي اليوم؟",
  "من العملاء الذين عليهم مستحقات؟",
  "أضف مهمة تصميم بوست لعميل … بسعر ٥٠٠ للتسليم بعد غد",
  "اعرض تقرير هذا الشهر مقارنة بالشهر الماضي",
  "سجّل دفعة ١٠٠٠ ج.م من … عبر إنستاباي",
  "ما المهام المتأخرة؟",
];

const KEY = "ebtikar-chat";

/** تنسيق بسيط وآمن: **عريض** وقوائم بالنقاط. بدون HTML خام. */
function Rich({ text }: { text: string }) {
  const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`} className="my-1 list-disc space-y-1 ps-5">{list}</ul>);
    list = [];
  };
  lines.forEach((l, i) => {
    const m = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(l);
    if (m) return list.push(<li key={i}>{inline(m[1])}</li>);
    flush();
    if (/^#{1,4}\s/.test(l)) out.push(<p key={i} className="mt-2 font-bold">{inline(l.replace(/^#+\s/, ""))}</p>);
    else if (l.trim()) out.push(<p key={i}>{inline(l)}</p>);
    else out.push(<div key={i} className="h-2" />);
  });
  flush();
  return <div className="space-y-1 leading-7">{out}</div>;
}

export function Chat({ name, enabled }: { name: string; enabled: boolean }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) setMsgs(JSON.parse(saved));
    } catch {}
    return () => abort.current?.abort();
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30)));
    } catch {}
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, tool]);

  const patchLast = (f: (m: Msg) => Msg) => setMsgs((all) => [...all.slice(0, -1), f(all[all.length - 1])]);

  async function send(text: string, base = msgs) {
    const q = text.trim();
    if (!q || busy) return;
    const history = [...base.filter((m) => !m.error && m.content), { role: "user" as const, content: q }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setTool(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    let gotText = false;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content: content.slice(0, 4000) })) }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "تعذّر الوصول للمساعد. حاول مرة أخرى.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as { t: string; v?: string };
          if (ev.t === "text") {
            gotText = true;
            setTool(null);
            patchLast((m) => ({ ...m, content: m.content + ev.v }));
          } else if (ev.t === "tool") setTool(ev.v ?? null);
          else if (ev.t === "changed") router.refresh();
          else if (ev.t === "error") throw new Error(ev.v);
          else if (ev.t === "done") finished = true;
        }
      }
      if (!finished) throw new Error("انقطع الاتصال قبل اكتمال الرد.");
    } catch (e) {
      if (ctrl.signal.aborted) {
        patchLast((m) => ({ ...m, content: m.content ? `${m.content}\n\n(أُوقف الرد)` : "أُوقف الرد." }));
      } else {
        const msg = e instanceof TypeError ? "لا يوجد اتصال بالإنترنت. تحقق من الشبكة وحاول مرة أخرى." : (e as Error).message;
        patchLast((m) => (gotText ? { ...m, content: `${m.content}\n\n⚠ ${msg}` } : { role: "assistant", content: msg, error: true }));
      }
    } finally {
      setBusy(false);
      setTool(null);
      abort.current = null;
      box.current?.focus();
    }
  }

  const retry = () => {
    const lastUser = [...msgs].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    const i = msgs.lastIndexOf(lastUser);
    send(lastUser.content, msgs.slice(0, i));
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-3xl flex-col lg:min-h-[calc(100dvh-4rem)]">
      <div className="flex-1 space-y-5 pb-4">
        {msgs.length === 0 ? (
          <div className="pt-6 text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-navy shadow-lg shadow-b-900/20">
              <Mark white className="size-10" />
            </span>
            <h1 className="mt-4 text-2xl font-bold">أهلًا {name}، كيف أساعدك؟</h1>
            <p className="mt-1 text-ink-3">أضيف المهام والدفعات، وأجهّز التقارير، وأجيب عن أسئلتك عن عملك.</p>
            {!enabled && (
              <p className="mx-auto mt-4 max-w-md rounded-xl bg-warn-bg p-3 text-sm text-warn-ink">المساعد غير مفعّل بعد على الخادم. سيعمل بمجرد إضافة مفتاح الخدمة.</p>
            )}
            <div className="mt-8 grid gap-3 text-start sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => (s.includes("…") ? (setInput(s), box.current?.focus()) : send(s))}
                  className="card p-4 text-sm text-ink-2 transition hover:border-[color:var(--color-b-300)] hover:text-ink"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-start">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ss-md bg-b-600 px-4 py-2.5 text-white">{m.content}</div>
              </div>
            ) : (
              <div key={i} className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-navy">
                  <Mark white className="size-5" />
                </span>
                <div className={`min-w-0 flex-1 pt-0.5 ${m.error ? "text-bad-ink" : ""}`} aria-live={i === msgs.length - 1 ? "polite" : undefined}>
                  {m.error ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bad-bg p-3 text-sm">
                      <AlertCircle className="size-4" /> {m.content}
                      {i === msgs.length - 1 && (
                        <button type="button" onClick={retry} className="btn btn-secondary h-8 px-3 text-xs">
                          <RotateCcw className="size-3.5" /> إعادة المحاولة
                        </button>
                      )}
                    </div>
                  ) : m.content ? (
                    <Rich text={m.content} />
                  ) : (
                    <span className="inline-flex items-center gap-2 text-ink-3">
                      <span className="flex gap-1">
                        <span className="size-1.5 animate-bounce rounded-full bg-b-500" />
                        <span className="size-1.5 animate-bounce rounded-full bg-b-500 [animation-delay:120ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-b-500 [animation-delay:240ms]" />
                      </span>
                      {tool ? `${tool}…` : "يفكر…"}
                    </span>
                  )}
                  {m.content && busy && i === msgs.length - 1 && tool && <p className="mt-2 text-sm text-ink-3">{tool}…</p>}
                </div>
              </div>
            ),
          )
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="sticky bottom-20 z-10 bg-page pb-2 pt-2 lg:bottom-0 lg:pb-6"
      >
        <div className="card flex items-end gap-2 p-2 focus-within:border-[color:var(--color-b-400)] focus-within:ring-4 focus-within:ring-b-100">
          <textarea
            ref={box}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, 4000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="اكتب طلبك… مثال: أضف مهمة مونتاج لعميل سارة"
            aria-label="رسالتك للمساعد"
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 outline-none [field-sizing:content]"
          />
          {msgs.length > 0 && !busy && (
            <button type="button" onClick={() => (setMsgs([]), sessionStorage.removeItem(KEY))} className="btn btn-ghost size-11 p-0" aria-label="محادثة جديدة" title="محادثة جديدة">
              <Trash2 className="size-5" />
            </button>
          )}
          {busy ? (
            <button type="button" onClick={() => abort.current?.abort()} className="btn btn-secondary size-11 p-0" aria-label="إيقاف الرد" title="إيقاف">
              <Square className="size-4 fill-current" />
            </button>
          ) : (
            <button type="submit" disabled={!input.trim()} className="btn btn-primary size-11 p-0" aria-label="إرسال">
              <ArrowUp className="size-5" />
            </button>
          )}
        </div>
        <p className="mt-1.5 text-center text-xs text-ink-3">قد يخطئ المساعد أحيانًا؛ راجع الأرقام المهمة.</p>
      </form>
    </div>
  );
}
