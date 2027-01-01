"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowRight, AtSign, CalendarDays, CircleHelp, Download, FileSpreadsheet, Hash, Keyboard, LayoutTemplate, ListChecks, Loader2, TableProperties, TriangleAlert, Upload, UserPlus, UserRound } from "lucide-react";
import { addTasks, readTasksFile, undoTasks, type BulkItem } from "@/app/bulk-actions";
import { STATUS_COLORS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDate, fmtNum, fmtWeekday, money } from "@/lib/format";
import { count } from "@/lib/plural";
import { Bulk, dupKey, MAX_BULK, memberKey, norm, rowErrors, similar, type BulkRow } from "@/lib/quick-tasks";
import { matches } from "@/lib/search";
import { normDigits, type FieldErrors } from "@/lib/validation";
import { hasAmount } from "@/lib/work";
import { useApp } from "./app-context";
import { BulkReview } from "./bulk-review";
import { Alert } from "./form";
import { Menu } from "./menu";
import { toast } from "./toast";
import { Badge, Empty } from "./ui";

const DRAFT = "eb-bulk-draft";
const store = {
  get: () => {
    try {
      return sessionStorage.getItem(DRAFT) ?? "";
    } catch {
      return "";
    }
  },
  set: (v: string) => {
    try {
      if (v) sessionStorage.setItem(DRAFT, v);
      else sessionStorage.removeItem(DRAFT);
    } catch {
      /* التخزين معطّل: يعمل كل شيء دون حفظ المسودة */
    }
  },
};
const uuid = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
/** «إضافة مهمة واحدة»، «إضافة مهمتين»، «إضافة ٥ مهام» */
const addLabel = (n: number) => `إضافة ${n === 2 ? "مهمتين" : count(n, "task")}`;

export interface Checked {
  row: BulkRow;
  errors: Record<string, string>;
  dup: boolean;
}
const without = (issues: FieldErrors, key: string): FieldErrors => Object.fromEntries(Object.entries(issues).filter(([k]) => k !== key));
/** الموظف يرى العنوان والتعليمات، فننبّه إن كان فيهما مبلغ */
export const showsMoney = (r: BulkRow) => !!r.assignee && (hasAmount(r.title) || hasAmount(r.brief));

export function BulkTasks({ existing, initialTab, client }: { existing: string[]; initialTab: "text" | "file"; client?: { id: string; name: string } }) {
  const app = useApp();
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [text, setText] = useState(client ? `العميل: ${client.name}\n` : "");
  const [alias, setAlias] = useState<Record<string, string>>({});
  const [review, setReview] = useState<{ rows: BulkRow[]; from: string } | null>(null);
  const [skipDup, setSkipDup] = useState(true);
  const [showClient, setShowClient] = useState(false);
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const sent = useRef({ key: "", ids: [] as string[] });

  // المسودة تعود بعد تحديث الصفحة أو الرجوع إليها
  useEffect(() => {
    const d = store.get();
    if (d.trim() && !client) setText(d);
  }, [client]);
  const write = (v: string) => {
    setText(v);
    if (!client) store.set(v); // مسودة صفحة العميل لا تحل محل المسودة العامة
    setError("");
  };

  const later = useDeferredValue(text);
  const typed = useMemo(() => new Bulk(app, alias).text(later), [app, alias, later]);
  const rows = review ? review.rows : typed;
  const dups = useMemo(() => new Set(existing), [existing]);
  const checked = useMemo<Checked[]>(
    () => rows.map((row) => ({ row, errors: rowErrors(row), dup: !!row.client_id && dups.has(dupKey(row.client_id, row.title, row.due_date || null)) })),
    [rows, dups],
  );

  const dupCount = checked.filter((c) => c.dup).length;
  const take = skipDup ? checked.filter((c) => !c.dup) : checked;
  const bad = take.filter((c) => Object.keys(c.errors).length);
  const fresh = new Map(take.filter((c) => !c.row.client_id && c.row.client.trim()).map((c) => [norm(c.row.client), c.row.client]));
  const total = take.reduce((s, c) => s + (c.row.package_id ? 0 : Number(normDigits(c.row.price)) || 0), 0);
  const staff = new Set(take.map((c) => c.row.assignee).filter(Boolean)).size;
  const tooMany = take.length > MAX_BULK;

  /** اختيار عميل مسجل بدل الاسم المكتوب، في كل الصفوف التي تحمله */
  const pickClient = (name: string, id: string) => {
    if (!review) return setAlias((a) => ({ ...a, [norm(name)]: id }));
    const c = app.clients.find((x) => x.id === id)!;
    setReview({ ...review, rows: review.rows.map((r) => (!r.client_id && norm(r.client) === norm(name) ? { ...r, client: c.name, client_id: id } : r)) });
  };

  /** اختيار موظف بدل اسم غير معروف، في كل الصفوف التي تحمله */
  const pickMember = (name: string, id: string) => {
    if (!review) return setAlias((a) => ({ ...a, [memberKey(name)]: id }));
    const m = app.team.find((x) => x.id === id)!;
    setReview({ ...review, rows: review.rows.map((r) => (!r.assignee && norm(r.member) === norm(name) ? { ...r, member: m.name, assignee: id, issues: without(r.issues, "assignee") } : r)) });
  };
  /** ملف مُلئ لعميل آخر: ينقل كل صفوفه إلى عميل هذه الصفحة، ومعها الباقة إن كانت له باقة بالاسم نفسه */
  const moveAll = () =>
    setReview({
      ...review!,
      rows: review!.rows.map((r) => {
        if (r.client_id === client!.id) return r;
        const k = r.pkg ? app.packages.find((x) => x.client_id === client!.id && norm(x.name) === norm(r.pkg)) : undefined;
        const issues = without(r.issues, "package_id");
        if (r.pkg && !k) issues.package_id = `لا توجد باقة باسم «${r.pkg.slice(0, 40)}» لهذا العميل`;
        return { ...r, client: client!.name, client_id: client!.id, pkg: r.pkg, package_id: k?.id ?? "", issues };
      }),
    });
  const others = review && client ? checked.filter((c) => c.row.client_id !== client.id).length : 0;

  const save = () => {
    if (saving || !take.length) return;
    if (tooMany) return setError(`الحد الأقصى ${count(MAX_BULK, "task")} في المرة الواحدة، ولديك ${count(take.length, "task")}. قسّمها على مرتين.`);
    if (bad.length) {
      const el = document.querySelector<HTMLElement>("[data-bad=true]");
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus({ preventScroll: true });
      return setError(`${bad.length === 1 ? "مهمة واحدة تحتاج" : `${count(bad.length, "task")} تحتاج`} إلى تعديل قبل الحفظ.`);
    }
    setError("");
    const plain = take.map(({ row: r }): Omit<BulkItem, "id"> => ({ client: r.client, client_id: r.client_id, package_id: r.package_id, title: r.title, type: r.type, status: r.status, price: r.price, hours: r.hours, due_date: r.due_date, notes: r.notes, assignee: r.assignee, brief: r.brief }));
    // المحاولة الثانية لنفس القائمة تحمل المعرّفات نفسها، فلا تتكرر المهام إن كانت الأولى قد وصلت
    const key = JSON.stringify([plain, showClient]);
    if (sent.current.key !== key) sent.current = { key, ids: plain.map(uuid) };
    const { ids } = sent.current;
    start(async () => {
      const r = await addTasks(plain.map((p, i) => ({ ...p, id: ids[i] })), showClient).catch(() => null);
      if (!r) return setError("تعذّر الاتصال بالخادم. قائمتك ما زالت هنا؛ تحقق من الشبكة ثم أعد المحاولة.");
      if (r.error) return setError(r.error);
      if (!client) store.set("");
      toast(`أُضيفت ${count(r.ids.length, "task")}${r.told ? `، وأُبلغ ${count(r.told, "member")}` : ""}`, "ok", {
        label: "تراجع",
        run: async () => {
          const e = await undoTasks(r.ids, r.clientIds).catch(() => "تعذّر الاتصال. لم يتم التراجع.");
          toast(e ?? "أُلغيت الإضافة", e ? "bad" : "ok");
        },
      });
      router.push(client ? `/clients/${client.id}` : "/tasks");
    });
  };

  const summary = (
    <div className={`${review ? "sticky" : "lg:sticky"} bottom-[calc(env(safe-area-inset-bottom)+92px)] z-10 mt-4 rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-pop)] md:p-4 lg:bottom-5`}>
      {error && <Alert tone="bad">{error}</Alert>}
      {dupCount > 0 && (
        <label className="mb-3 flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={skipDup} onChange={(e) => setSkipDup(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-b-600" />
          <span>
            تخطي المسجَّل من قبل <span className="text-ink-3">({count(dupCount, "task")} بنفس العنوان والعميل والموعد)</span>
          </span>
        </label>
      )}
      {staff > 0 && (
        <label className="mb-3 flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={showClient} onChange={(e) => setShowClient(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-b-600" />
          <span>إظهار اسم العميل للموظفين</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="min-w-0 flex-1 text-sm text-ink-2" aria-live="polite">
          <b className="num text-[15px] text-ink">{count(take.length, "task")}</b>
          {total > 0 && <> · <span className="num">{money(total)}</span></>}
          {staff > 0 && <> · <span>{count(staff, "member")}</span></>}
          {fresh.size > 0 && <> · <span className="font-semibold text-b-700">{count(fresh.size, "newClient")}</span></>}
          {bad.length > 0 && <> · <span className="font-semibold text-bad-ink">{fmtNum(bad.length)} للتعديل</span></>}
        </p>
        <div className="flex w-full gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
          {!review && (
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => (setReview({ rows: typed, from: "النص" }), setError(""), window.scrollTo({ top: 0 }))}>
              <TableProperties className="size-[18px]" aria-hidden /> تعديل في جدول
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={saving || !take.length} aria-busy={saving} onClick={save}>
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden /> جارٍ الحفظ…
              </>
            ) : take.length ? (
              addLabel(take.length)
            ) : (
              "لا جديد لإضافته"
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (review)
    return (
      <div className="animate-rise">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">راجع المهام قبل إضافتها</h2>
            <p className="text-sm text-ink-2">من {review.from}. عدّل أي خانة مباشرة، ولن يُحفظ شيء قبل ضغط «إضافة».</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => (setReview(null), setError(""))}>
            <ArrowRight className="size-4" aria-hidden /> رجوع
          </button>
        </div>
        {others > 0 && (
          <Alert tone="info">
            {others === checked.length ? "هذا الملف ليس" : `في الملف ${count(others, "task")} ليست`} لعميل «{client!.name}»، وستُضاف إلى العميل المكتوب في الملف.
            <button type="button" className="btn btn-secondary btn-sm mt-2 flex max-w-full" disabled={saving} onClick={moveAll}>
              أضفها كلها إلى {client!.name}
            </button>
          </Alert>
        )}
        <BulkReview items={checked} skipDup={skipDup} disabled={saving} showClient={!client || others > 0} onUseMember={pickMember} onChange={(rows) => (setReview({ ...review, rows }), setError(""))} onUseClient={pickClient} />
        {rows.length > 0 && summary}
      </div>
    );

  return (
    <>
      <div role="tablist" aria-label="طريقة الإضافة" className="mb-4 flex rounded-xl border border-line-2 bg-surface p-1 sm:w-fit">
        {([["text", "كتابة سريعة", Keyboard], ["file", "رفع ملف إكسل", FileSpreadsheet]] as const).map(([v, l, Icon]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            onClick={() => (setTab(v), setError(""))}
            className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition duration-200 ${tab === v ? "bg-b-600 text-white" : "text-ink-2 hover:bg-surface-2"}`}
          >
            <Icon className="size-4" aria-hidden /> {l}
          </button>
        ))}
      </div>
      {tab === "file" ? (
        <FilePane client={client} onRows={(rows, from) => (setReview({ rows, from }), setSkipDup(true), window.scrollTo({ top: 0 }))} />
      ) : (
        <>
          <div className="grid items-start gap-4 md:gap-5 lg:grid-cols-2">
            <Composer value={text} onChange={write} onSubmit={save} />
            <section className="card min-w-0 overflow-hidden" aria-label="المعاينة">
              <h2 className="flex items-center justify-between border-b border-line px-4 py-3 text-[17px] font-bold md:px-5">
                المعاينة
                {typed.length > 0 && <span className="num text-sm font-semibold text-ink-3">{fmtNum(typed.length)}</span>}
              </h2>
              {typed.length ? (
                <ul className="divide-y divide-line">
                  {checked.slice(0, MAX_BULK).map((c) => (
                    <Preview key={c.row.line} item={c} skipped={c.dup && skipDup} onUseClient={pickClient} onUseMember={pickMember} />
                  ))}
                </ul>
              ) : (
                <Empty icon={ListChecks} title="مهامك تظهر هنا" text="كل سطر تكتبه يصبح مهمة، وترى كيف فهمناه قبل أن تحفظه." />
              )}
            </section>
          </div>
          {typed.length > 0 && summary}
        </>
      )}
    </>
  );
}

function Preview({ item: { row: r, errors, dup }, skipped, onUseClient, onUseMember }: { item: Checked; skipped: boolean; onUseClient: (name: string, id: string) => void; onUseMember: (name: string, id: string) => void }) {
  const { clients, team } = useApp();
  const nearM = !r.assignee && r.member ? similar(r.member, team.filter((m) => !m.hidden)) : null;
  const near = !r.client_id && r.client ? similar(r.client, clients) : null;
  const errs = Object.values(errors);
  const bad = errs.length > 0 && !skipped;
  return (
    <li data-bad={bad} className={`flex gap-3 px-4 py-3 md:px-5 ${bad ? "bg-bad-bg/50" : ""} ${skipped ? "opacity-55" : ""}`}>
      <span className="num mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-surface-2 px-1 text-xs font-bold text-ink-3" title="رقم السطر">{fmtNum(r.line)}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{r.title || "بلا عنوان"}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-ink-2">
          {r.client && (
            <span className="inline-flex items-center gap-1 font-medium">
              {r.client}
              {!r.client_id && <Badge className="bg-b-50 text-b-700"><UserPlus className="size-3" aria-hidden /> عميل جديد</Badge>}
            </span>
          )}
          {r.member && <span className="inline-flex items-center gap-1 font-medium"><UserRound className="size-3.5 text-ink-3" aria-hidden />{r.member}</span>}
          <span>{typeLabel(r.type)}</span>
          {r.status !== "todo" && <Badge className={STATUS_COLORS[r.status]}>{STATUS_LABELS[r.status]}</Badge>}
          {r.due_date && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5 text-ink-3" aria-hidden />{fmtWeekday(r.due_date)} {fmtDate(r.due_date)}</span>}
          {r.package_id ? <span>ضمن {r.pkg}</span> : Number(r.price) > 0 && !errors.price && <b className="num text-ink">{money(Number(r.price))}</b>}
          {Number(r.hours) > 0 && !errors.hours && <span className="num">{count(Number(r.hours), "hour")}</span>}
          {dup && <Badge className="bg-warn-bg text-warn-ink">{skipped ? "مسجَّلة من قبل، لن تُضاف" : "مسجَّلة من قبل"}</Badge>}
        </div>
        {r.brief && <p className="mt-1 text-[13px] break-words whitespace-pre-line text-ink-2">{r.assignee ? "للموظف" : "ملاحظات"}: {r.brief}</p>}
        {r.notes && <p className="mt-1 text-[13px] break-words whitespace-pre-line text-ink-3">ملاحظات: {r.notes}</p>}
        {near && !skipped && <DidYouMean name={r.client} near={near} onUse={onUseClient} />}
        {nearM && !skipped && <DidYouMean name={r.member} near={nearM} onUse={onUseMember} />}
        {!skipped && showsMoney(r) && <MoneyNote />}
        {bad && errs.map((e) => (
          <p key={e} className="mt-1.5 flex items-start gap-1 text-[13px] font-medium text-bad-ink"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {e}</p>
        ))}
      </div>
    </li>
  );
}

export const MoneyNote = () => (
  <p className="mt-1.5 flex items-start gap-1 text-[13px] font-medium text-warn-ink">
    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> في العنوان أو التعليمات مبلغ سيراه الموظف. احذفه إن كان يخص حساباتك.
  </p>
);

export function DidYouMean({ name, near, onUse }: { name: string; near: { id: string; name: string }; onUse: (name: string, id: string) => void }) {
  return (
    <p className="mt-1.5 text-[13px] text-ink-2">
      هل تقصد{" "}
      <button type="button" className="link" onClick={() => onUse(name, near.id)}>
        {near.name}
      </button>
      ؟
    </p>
  );
}

// ---------- الكتابة ----------
function Composer({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const { clients, types, team } = useApp();
  const mate = team.find((m) => !m.hidden)?.name;
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const live = useMemo(() => clients.filter((c) => !c.hidden), [clients]);
  const [a, b] = [live[0]?.name ?? "اسم العميل", live[1]?.name ?? "عميل آخر"];

  /** يكتب في مكان المؤشر، ويُبقي المؤشر بعد ما كُتب */
  const insert = (s: string, from = ref.current?.selectionStart ?? value.length, to = ref.current?.selectionEnd ?? from) => {
    const at = from + s.length;
    // متزامن عمدًا: لو تأخر ضبط المؤشر لحظة لقفز أمام ما يكتبه المستخدم بسرعة
    flushSync(() => {
      onChange(value.slice(0, from) + s + value.slice(to));
      setCaret(at);
    });
    ref.current?.focus();
    ref.current?.setSelectionRange(at, at);
  };
  const template = (t: string) => {
    const before = value.trim() ? `${value.trimEnd()}\n\n` : "";
    insert(before + t, 0, value.length);
  };

  // اقتراح العملاء بعد @ والأنواع بعد # أثناء الكتابة
  const word = /(?:^|\s)([@#])([^\s@#|]*)$/.exec(value.slice(0, caret));
  const hits = !word
    ? []
    : word[1] === "@"
      ? live.filter((c) => matches(c.name, word[2])).slice(0, 6).map((c) => c.name)
      : types.map(typeLabel).filter((t) => matches(t, word[2])).slice(0, 8);
  const complete = (name: string) => insert(`${word![1]}${name} `, caret - word![2].length - 1, caret);

  return (
    <section className="card min-w-0 p-4 md:p-5">
      <label htmlFor="bulk-text" className="mb-2 block text-[17px] font-bold">
        كل سطر مهمة
      </label>
      <div className="mb-2.5 flex min-h-9 flex-wrap items-center gap-2">
        {hits.length ? (
          hits.map((h, i) => (
            <button key={h} type="button" className={`chip animate-fade ${i === 0 && word![2] ? "!border-[color:var(--color-b-400)] !text-b-700" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => complete(h)}>
              {h}
            </button>
          ))
        ) : (
          <>
            {([["@", "عميل", AtSign], ["#", "نوع", Hash]] as const).map(([c, l, Icon]) => (
              <button key={c} type="button" className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(/(^|\s)$/.test(value.slice(0, ref.current?.selectionStart ?? value.length)) ? c : ` ${c}`)}>
                <Icon className="size-3.5" aria-hidden /> {l}
              </button>
            ))}
            <button type="button" className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(" | ")}>
              <b aria-hidden>|</b> فاصل
            </button>
            <Menu
              label="قوالب جاهزة"
              className="chip ms-auto"
              items={[
                { label: "مهام لعميل واحد", onSelect: () => template(`العميل: ${a}\n- تصميم شعار | 2500 | غدًا\n- مونتاج فيديو | 1500 | الخميس\n- جلسة تصوير | 3000 | 3 ساعات | بعد أسبوع`) },
                { label: "مهام لأكثر من عميل", onSelect: () => template(`تصميم شعار @${a} 2500 غدًا\nمونتاج فيديو @${b} 1500 الخميس\nجلسة تصوير @${a} 3000 بعد أسبوع`) },
                { label: "خطة شهر سوشيال ميديا", onSelect: () => template(`العميل: ${a} | الموعد: نهاية الشهر\n- تصميم 8 منشورات | 4000\n- تصميم 4 ستوري | 1200\n- مونتاج 4 ريلز | 6000\n- جلسة تصوير | 3000 | 3 ساعات`) },
              ]}
            >
              <LayoutTemplate className="size-4" aria-hidden /> قوالب جاهزة
            </Menu>
          </>
        )}
      </div>
      <textarea
        id="bulk-text"
        ref={ref}
        dir="rtl"
        value={value}
        spellCheck={false}
        maxLength={60000}
        onChange={(e) => (onChange(e.target.value), setCaret(e.target.selectionStart))}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onSubmit();
          } else if (e.key === "Tab" && !e.shiftKey && hits.length && word![2]) {
            e.preventDefault();
            complete(hits[0]);
          }
        }}
        placeholder={`العميل: ${a}\n- تصميم شعار | 2500 | غدًا\n- مونتاج فيديو | 1500 | الخميس`}
        className="field-input h-52 resize-y py-3 leading-8 sm:h-72"
        aria-describedby="bulk-help"
      />

      <details id="bulk-help" className="group mt-4 rounded-xl bg-page">
        <summary className="flex h-11 list-none items-center gap-2 px-3.5 text-sm font-semibold text-b-700 [&::-webkit-details-marker]:hidden">
          <CircleHelp className="size-4" aria-hidden /> كيف أكتب المهمة؟
        </summary>
        <dl className="space-y-3 px-3.5 pb-4 text-sm leading-6 text-ink-2 *:block [&_b]:font-semibold [&_b]:text-ink">
          <div><b>بالفواصل:</b> العنوان أولًا، ثم أي ترتيب للعميل والسعر والموعد والنوع.<Sample>{`تصميم شعار | ${a} | 2500 | غدًا`}</Sample></div>
          <div><b>بلا فواصل:</b> العميل بعد @ والنوع بعد #، والسعر والموعد في آخر السطر.<Sample>{`تصميم شعار @${a} #تصميم 2500 الخميس`}</Sample></div>
          <div><b>عميل واحد لعدة مهام:</b> اكتبه في سطر وحده، ويسري على ما تحته حتى تكتب غيره. وكذلك الموعد والنوع والباقة والحالة.<Sample>{`العميل: ${a}`}</Sample></div>
          {mate && <div><b>إسناد لموظف:</b> اكتب اسمه بين الفواصل، أو في سطر وحده ليسري على ما تحته.<Sample>{`تصميم شعار | ${mate} | غدًا`}</Sample><Sample>{`الموظف: ${mate}`}</Sample></div>}
          <div><b>المواعيد:</b> 25/12، 25 ديسمبر، اليوم، غدًا، الخميس، بعد ٣ أيام، نهاية الشهر.</div>
          <div><b>الساعات والحالة:</b> «3 ساعات»، «قيد التنفيذ»، «تم التسليم».</div>
        </dl>
      </details>
    </section>
  );
}

const Sample = ({ children }: { children: string }) => <code className="mt-1 block rounded-lg border border-line bg-surface px-3 py-1.5 font-sans text-[13px] break-words text-ink">{children}</code>;

// ---------- الملف ----------
function FilePane({ client, onRows }: { client?: { id: string; name: string }; onRows: (rows: BulkRow[], from: string) => void }) {
  const app = useApp();
  const team = app.team.some((m) => !m.hidden);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [busy, start] = useTransition();

  const read = (file?: File) => {
    if (!file || busy) return;
    setError("");
    setName(file.name);
    // الفحص هنا قبل الرفع يوفّر انتظار ملف سيُرفض
    if (!/\.(xlsx|csv)$/i.test(file.name)) return setError("الملف يجب أن يكون بصيغة xlsx أو csv. إن كان بصيغة xls فاحفظه من إكسل بصيغة xlsx أولًا.");
    if (file.size > 3 * 1024 * 1024) return setError("حجم الملف أكبر من ٣ ميجابايت.");
    start(async () => {
      const fd = new FormData();
      fd.set("file", file);
      const r: Awaited<ReturnType<typeof readTasksFile>> = await readTasksFile(fd).catch(() => ({ error: "تعذّر رفع الملف. تحقق من الشبكة ثم أعد المحاولة." }));
      const rows = r.rows ? new Bulk(app).table(r.rows, { file: r.client, page: client?.id }) : null;
      if (!rows) return setError(r.error ?? "تعذّرت قراءة الملف.");
      if (!rows.length) return setError("الملف لا يحتوي على مهام. اكتب مهامك تحت صف العناوين ثم ارفعه.");
      if (rows.length > MAX_BULK) return setError(`في الملف ${count(rows.length, "task")}، والحد الأقصى ${count(MAX_BULK, "task")} في المرة الواحدة. قسّمه على ملفين أو أكثر.`);
      onRows(rows, `ملف «${file.name}»`);
    });
  };

  return (
    <div className="grid items-start gap-4 animate-rise md:gap-5 lg:grid-cols-2">
      <section className="card p-4 md:p-5">
        <Step n={1} title={client ? `نزّل قالب ${client.name} واملأه` : "نزّل القالب واملأه"} />
        <p className="mb-4 text-sm leading-7 text-ink-2">
          كل صف مهمة، والمطلوب فقط {client ? "عنوانها، فالعميل محدد في القالب" : "عنوان المهمة والعميل"}.{" "}
          {team ? "اختر أمام كل مهمة الموظف المسؤول عنها، واكتب له التعليمات والموعد، وتصله مهامه فور إضافتها." : "حدّد لكل مهمة موعدها ونوعها وسعرها من قوائم جاهزة."}
        </p>
        <a href={`/api/tasks-template${client ? `?client=${client.id}` : ""}`} download className="btn btn-secondary w-full sm:w-auto">
          <Download className="size-[18px]" aria-hidden /> تنزيل قالب إكسل
        </a>
        {!team && (
          <p className="mt-4 text-[13px] leading-6 text-ink-2">
            لإسناد المهام من الملف، <Link href="/team?new=1" className="link">أضف موظفيك</Link> أولًا، ثم نزّل القالب لتجد أسماءهم فيه.
          </p>
        )}
        <p className="mt-4 text-[13px] leading-6 text-ink-3">لديك ملف خاص بك؟ يكفي أن يكون فيه صف عناوين به «المهمة» و«{client ? "الموظف" : "العميل"}»، بأي ترتيب للأعمدة.</p>
      </section>
      <section className="card p-4 md:p-5">
        <Step n={2} title="ارفع الملف" />
        {error && <Alert tone="bad">{error}</Alert>}
        <label
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            read(e.dataTransfer.files[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 py-9 text-center transition has-focus-visible:ring-4 has-focus-visible:ring-b-100 ${over ? "border-[color:var(--color-b-500)] bg-b-50" : "border-line-2 bg-page hover:border-[color:var(--color-b-400)] hover:bg-b-50"}`}
        >
          <span className={`mb-2 grid size-14 place-items-center rounded-2xl bg-b-100 text-b-700 transition duration-200 ${over ? "-translate-y-1" : ""}`}>
            {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <Upload className="size-6" aria-hidden />}
          </span>
          <span className="max-w-full truncate font-semibold" aria-live="polite">{busy ? `جارٍ قراءة ${name}…` : "اختر الملف أو اسحبه هنا"}</span>
          <span className="text-[13px] text-ink-3">xlsx أو csv، حتى {count(MAX_BULK, "task")}</span>
          <input
            type="file"
            name="tasks-file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              read(e.target.files?.[0]);
              e.target.value = ""; // يسمح باختيار الملف نفسه بعد تعديله
            }}
          />
        </label>
        <p className="mt-3 text-[13px] text-ink-3">تراجع المهام وتعدّلها في الخطوة التالية قبل حفظها.</p>
      </section>
    </div>
  );
}

const Step = ({ n, title }: { n: number; title: string }) => (
  <h2 className="mb-2 flex items-center gap-2.5 text-[17px] font-bold">
    <span className="num grid size-7 place-items-center rounded-full bg-b-600 text-sm text-white">{fmtNum(n)}</span> {title}
  </h2>
);
