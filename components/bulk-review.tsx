"use client";

import { memo, useCallback, useMemo, useRef, useState } from "react";
import { ChevronDown, ListChecks, TriangleAlert, X } from "lucide-react";
import { STATUS_LABELS, STATUS_ORDER, typeLabel } from "@/lib/constants";
import { fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import { similar, type BulkRow } from "@/lib/quick-tasks";
import type { FieldErrors } from "@/lib/validation";
import { useApp } from "./app-context";
import { DidYouMean, MoneyNote, showsMoney, type Checked } from "./bulk-tasks";
import { Badge, Empty } from "./ui";

const STEP = 40;
const NEW = "new:";
/** قيمة لم نفهمها: يصححها المستخدم أو يستغني عنها بضغطة */
const IGNORE: Record<string, string> = { due_date: "إضافتها بلا موعد", package_id: "إضافتها بلا باقة", status: "اعتبارها «لم يبدأ»", assignee: "إضافتها بلا موظف" };
/** أعمدة الكمبيوتر. مع الموظفين تنتقل «الحالة» إلى باقي التفاصيل، ومع عميل واحد يختفي عموده */
const GRIDS = {
  client: "lg:grid-cols-[28px_minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_104px_148px_minmax(0,1.1fr)_80px]",
  one: "lg:grid-cols-[28px_minmax(0,2.2fr)_minmax(0,1fr)_104px_148px_minmax(0,1.1fr)_80px]",
  clientTeam: "lg:grid-cols-[28px_minmax(0,2.1fr)_minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1fr)_96px_148px_80px]",
  oneTeam: "lg:grid-cols-[28px_minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_104px_148px_80px]",
};

/** جدول قابل للتعديل على الكمبيوتر، وبطاقات على الجوال */
export function BulkReview({ items, skipDup, disabled, showClient, onChange, onUseClient, onUseMember }: { items: Checked[]; skipDup: boolean; disabled: boolean; showClient: boolean; onChange: (rows: BulkRow[]) => void; onUseClient: (name: string, id: string) => void; onUseMember: (name: string, id: string) => void }) {
  const { team } = useApp();
  const showTeam = team.some((m) => !m.hidden) || items.some((c) => c.row.member);
  const [shown, setShown] = useState(STEP);
  const [onlyBad, setOnlyBad] = useState(false);
  const isBad = (c: Checked) => Object.keys(c.errors).length > 0 && !(c.dup && skipDup);
  const bad = items.filter(isBad).length;
  // عند إصلاح آخر خطأ تعود القائمة كاملة
  const list = onlyBad && bad ? items.filter(isBad) : items;
  // ما يحتاج تعديلًا ولم يُعرض بعد يظهر دائمًا، فلا يبقى خطأ مخفي
  const lastBad = list.reduce((m, c, i) => (isBad(c) ? i : m), -1);
  const visible = list.slice(0, Math.max(shown, lastBad + 1));

  const latest = useRef({ items, onChange, onUseClient, onUseMember });
  latest.current = { items, onChange, onUseClient, onUseMember };
  const patch = useCallback((line: number, p: Partial<BulkRow>, clear: string[]) => {
    const { items, onChange } = latest.current;
    onChange(
      items.map(({ row: r }) => {
        if (r.line !== line) return r;
        const issues = { ...r.issues };
        for (const k of clear) delete issues[k];
        return { ...r, ...p, issues };
      }),
    );
  }, []);
  const remove = useCallback((line: number) => latest.current.onChange(latest.current.items.filter((c) => c.row.line !== line).map((c) => c.row)), []);
  const pickClient = useCallback((name: string, id: string) => latest.current.onUseClient(name, id), []);
  const pickMember = useCallback((name: string, id: string) => latest.current.onUseMember(name, id), []);
  const fresh = useMemo(() => [...new Set(items.filter((c) => !c.row.client_id && c.row.client.trim()).map((c) => c.row.client))].join("\n"), [items]);

  if (!items.length)
    return (
      <div className="card">
        <Empty icon={ListChecks} title="لم تبقَ مهام في القائمة" text="ارجع لتكتب مهام أخرى أو ترفع ملفًا آخر." />
      </div>
    );
  return (
    <>
      {bad > 0 && (
        <button type="button" className="chip mb-3 !text-bad-ink aria-pressed:!border-bad aria-pressed:!bg-bad-bg" aria-pressed={onlyBad} onClick={() => setOnlyBad(!onlyBad)}>
          <TriangleAlert className="size-3.5" aria-hidden /> {onlyBad ? "عرض الكل" : `عرض ما يحتاج تعديلًا فقط (${fmtNum(bad)})`}
        </button>
      )}
      <fieldset disabled={disabled} className="card min-w-0 overflow-hidden disabled:opacity-60">
        <div aria-hidden className={`hidden gap-2 border-b border-line bg-page/70 px-4 py-2.5 text-xs font-bold text-ink-3 lg:grid ${GRIDS[`${showClient ? "client" : "one"}${showTeam ? "Team" : ""}`]}`}>
          {["#", "المهمة", ...(showClient ? ["العميل"] : []), ...(showTeam ? ["الموظف"] : []), "النوع", "السعر", "الموعد النهائي", ...(showTeam ? [] : ["الحالة"]), ""].map((h, i) => (
            <span key={i}>{h}</span>
          ))}
        </div>
        <div className="divide-y divide-line">
          {visible.map((c) => (
            <Row key={c.row.line} row={c.row} errors={c.errors} errorKey={JSON.stringify(c.errors)} dup={c.dup} skipped={c.dup && skipDup} fresh={fresh} showClient={showClient} showTeam={showTeam} onPatch={patch} onRemove={remove} onUseClient={pickClient} onUseMember={pickMember} />
          ))}
        </div>
        {list.length > visible.length && (
          <div className="border-t border-line p-3 text-center">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShown(visible.length + STEP)}>
              عرض المزيد ({fmtNum(list.length - visible.length)})
            </button>
          </div>
        )}
      </fieldset>
    </>
  );
}

interface RowProps {
  row: BulkRow;
  errors: FieldErrors;
  errorKey: string;
  dup: boolean;
  skipped: boolean;
  /** أسماء العملاء الجدد في القائمة كلها، ليختار الصف واحدًا منها */
  fresh: string;
  showClient: boolean;
  showTeam: boolean;
  onPatch: (line: number, p: Partial<BulkRow>, clear: string[]) => void;
  onRemove: (line: number) => void;
  onUseClient: (name: string, id: string) => void;
  onUseMember: (name: string, id: string) => void;
}

const Row = memo(
  function Row({ row: r, errors, dup, skipped, fresh, showClient, showTeam, onPatch, onRemove, onUseClient, onUseMember }: RowProps) {
    const { clients, packages, types, team } = useApp();
    const [more, setMore] = useState(false);
    const pkgs = packages.filter((k) => k.client_id === r.client_id && (!k.hidden || k.id === r.package_id));
    const extraBad = errors.hours || errors.notes || errors.brief || errors.package_id || (showTeam && errors.status);
    const open = more || !!extraBad;
    const near = !r.client_id && r.client ? similar(r.client, clients) : null;
    const staff = team.filter((m) => !m.hidden);
    const nearM = !r.assignee && r.member ? similar(r.member, staff) : null;
    const typeOpts = types.includes(r.type) || !r.type ? types : [...types, r.type];
    const bad = !skipped && Object.keys(errors).length > 0;
    const inv = (k: string) => (errors[k] && !skipped ? true : undefined);
    const name = r.title || "المهمة";
    const lbl = "mb-1 block text-xs font-semibold text-ink-3";
    const top = `${lbl} lg:sr-only`;
    const id = (k: string) => `b${r.line}-${k}`;
    const statusSelect = (
      <select id={id("status")} value={r.status} aria-invalid={inv("status")} className="field-input lg:h-10" onChange={(e) => onPatch(r.line, { status: e.target.value as BulkRow["status"] }, ["status"])}>
        {STATUS_ORDER.map((s) => (
          <option key={s} value={s}>{STATUS_LABELS[s]}</option>
        ))}
      </select>
    );
    const rest = showTeam ? "التعليمات والحالة والباقة والملاحظات" : "الباقة والساعات والملاحظات";
    const extras = [showTeam && r.status !== "todo" && STATUS_LABELS[r.status], r.brief && (r.assignee ? "تعليمات للموظف" : "تعليمات"), r.package_id && `ضمن ${r.pkg}`, Number(r.hours) > 0 && count(Number(r.hours), "hour"), r.notes && "ملاحظات"].filter(Boolean).join(" · ");

    return (
      <div data-bad={bad} className={`px-4 py-3.5 transition-colors lg:py-2.5 ${bad ? "bg-bad-bg/40" : ""} ${skipped ? "opacity-55" : ""}`}>
        <div className={`grid grid-cols-2 items-end gap-x-3 gap-y-3 lg:items-center lg:gap-2 ${GRIDS[`${showClient ? "client" : "one"}${showTeam ? "Team" : ""}`]}`}>
          <span className="num hidden text-xs font-bold text-ink-3 lg:block">{fmtNum(r.line)}</span>
          <div className="col-span-2 flex items-end gap-2 lg:col-span-1">
            <div className="min-w-0 flex-1">
              <label htmlFor={id("title")} className={top}>المهمة</label>
              <input id={id("title")} value={r.title} maxLength={400} aria-invalid={inv("title")} className="field-input lg:h-10" onChange={(e) => onPatch(r.line, { title: e.target.value }, ["title"])} />
            </div>
            <button type="button" className="icon-btn !size-11 lg:hidden" aria-label={`حذف ${name} من القائمة`} onClick={() => onRemove(r.line)}>
              <X className="size-4" />
            </button>
          </div>
          {showClient && <div className="col-span-2 min-w-0 lg:col-span-1">
            <label htmlFor={id("client")} className={top}>العميل</label>
            <select
              id={id("client")}
              value={r.client_id || (r.client ? NEW + r.client : "")}
              aria-invalid={inv("client_id")}
              className="field-input lg:h-10"
              onChange={(e) => {
                const v = e.target.value;
                const isNew = v.startsWith(NEW);
                onPatch(r.line, { client_id: isNew ? "" : v, client: isNew ? v.slice(NEW.length) : (clients.find((c) => c.id === v)?.name ?? ""), pkg: "", package_id: "" }, ["client_id", "package_id"]);
              }}
            >
              <option value="">اختر العميل</option>
              {fresh && (
                <optgroup label="عملاء جدد من القائمة">
                  {fresh.split("\n").map((c) => (
                    <option key={c} value={NEW + c}>{c} (جديد)</option>
                  ))}
                </optgroup>
              )}
              {clients.filter((c) => !c.hidden || c.id === r.client_id).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>}
          {showTeam && (
            <div className="min-w-0">
              <label htmlFor={id("member")} className={top}>الموظف</label>
              <select
                id={id("member")}
                value={r.assignee}
                aria-invalid={inv("assignee")}
                className="field-input lg:h-10"
                onChange={(e) => onPatch(r.line, { assignee: e.target.value, member: staff.find((m) => m.id === e.target.value)?.name ?? "" }, ["assignee"])}
              >
                <option value="">أنا</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="min-w-0">
            <label htmlFor={id("type")} className={top}>النوع</label>
            <select id={id("type")} value={r.type} aria-invalid={inv("type")} className="field-input lg:h-10" onChange={(e) => onPatch(r.line, { type: e.target.value }, ["type"])}>
              {typeOpts.map((t) => (
                <option key={t} value={t}>{typeLabel(t)}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor={id("price")} className={top}>السعر</label>
            <input id={id("price")} value={r.package_id ? "" : r.price} disabled={!!r.package_id} placeholder={r.package_id ? "ضمن الباقة" : "٠"} inputMode="decimal" dir="ltr" aria-invalid={inv("price")} className="field-input num text-right lg:h-10" onChange={(e) => onPatch(r.line, { price: e.target.value }, ["price"])} />
          </div>
          <div className="min-w-0">
            <label htmlFor={id("due")} className={top}>الموعد النهائي</label>
            <input id={id("due")} type="date" value={r.due_date} aria-invalid={inv("due_date")} className="field-input lg:h-10" onChange={(e) => onPatch(r.line, { due_date: e.target.value }, ["due_date"])} />
          </div>
          {!showTeam && <div className="min-w-0">
            <label htmlFor={id("status")} className={top}>الحالة</label>
            {statusSelect}
          </div>}
          <div className="hidden justify-end lg:flex">
            <button type="button" className="icon-btn !size-9" aria-expanded={open} aria-label={`باقي تفاصيل ${name}`} title={rest} onClick={() => setMore(!more)}>
              <ChevronDown className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
            </button>
            <button type="button" className="icon-btn !size-9" aria-label={`حذف ${name} من القائمة`} title="حذف من القائمة" onClick={() => onRemove(r.line)}>
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* الأخطاء والتنبيهات */}
        <div className="lg:ps-9">
          {(dup || (!r.client_id && r.client && !skipped)) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {dup && <Badge className="bg-warn-bg text-warn-ink">{skipped ? "مسجَّلة من قبل، لن تُضاف" : "مسجَّلة من قبل"}</Badge>}
              {!r.client_id && r.client && <Badge className="bg-b-50 text-b-700">سيُضاف «{r.client}» كعميل جديد</Badge>}
            </div>
          )}
          {near && !skipped && <DidYouMean name={r.client} near={near} onUse={onUseClient} />}
          {nearM && !skipped && <DidYouMean name={r.member} near={nearM} onUse={onUseMember} />}
          {!skipped && showsMoney(r) && <MoneyNote />}
          {bad && Object.entries(errors).map(([k, e]) => (
            <p key={k} className="mt-1.5 flex items-start gap-1 text-[13px] font-medium text-bad-ink">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                {e}
                {r.issues[k] && IGNORE[k] && (
                  <button type="button" className="link ms-2" onClick={() => onPatch(r.line, k === "package_id" ? { pkg: "" } : k === "assignee" ? { member: "" } : {}, [k])}>
                    {IGNORE[k]}
                  </button>
                )}
              </span>
            </p>
          ))}
          <button type="button" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-b-700 lg:hidden" aria-expanded={open} onClick={() => setMore(!more)}>
            <ChevronDown className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden /> {extras || rest}
          </button>
          {!open && extras && <p className="mt-1 hidden text-[13px] text-ink-3 lg:block">{extras}</p>}
          {open && (
            <div className={`mt-3 grid grid-cols-2 gap-3 animate-fade ${showTeam ? "lg:grid-cols-4" : "lg:grid-cols-[1fr_140px_2fr]"}`}>
              {showTeam && (
                <>
                  <div className="col-span-2 min-w-0">
                    <label htmlFor={id("brief")} className={lbl}>تعليمات للموظف</label>
                    <textarea id={id("brief")} rows={3} value={r.brief} aria-invalid={inv("brief")} className="field-input h-auto min-h-20 py-2 leading-6" onChange={(e) => onPatch(r.line, { brief: e.target.value }, ["brief"])} />
                    {r.brief && !r.assignee && <p className="mt-1 text-xs text-ink-3">المهمة بلا موظف، فستُحفظ التعليمات ضمن ملاحظاتك.</p>}
                  </div>
                  <div className="col-span-2 min-w-0">
                    <label htmlFor={id("notes")} className={lbl}>ملاحظات خاصة بك</label>
                    <textarea id={id("notes")} rows={3} value={r.notes} aria-invalid={inv("notes")} className="field-input h-auto min-h-20 py-2 leading-6" onChange={(e) => onPatch(r.line, { notes: e.target.value }, ["notes"])} />
                  </div>
                  <div className="col-span-2 min-w-0">
                    <label htmlFor={id("status")} className={lbl}>الحالة</label>
                    {statusSelect}
                  </div>
                </>
              )}
              <div className="min-w-0">
                <label htmlFor={id("pkg")} className={lbl}>الباقة</label>
                <select
                  id={id("pkg")}
                  value={r.package_id}
                  disabled={!pkgs.length}
                  aria-invalid={inv("package_id")}
                  className="field-input lg:h-10"
                  onChange={(e) => onPatch(r.line, { package_id: e.target.value, pkg: pkgs.find((k) => k.id === e.target.value)?.name ?? "" }, ["package_id"])}
                >
                  <option value="">{pkgs.length ? "مهمة مستقلة" : "لا باقات للعميل"}</option>
                  {pkgs.map((k) => (
                    <option key={k.id} value={k.id}>{k.name}</option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor={id("hours")} className={lbl}>الساعات</label>
                <input id={id("hours")} value={r.hours} inputMode="decimal" placeholder="٠" dir="ltr" aria-invalid={inv("hours")} className="field-input num text-right lg:h-10" onChange={(e) => onPatch(r.line, { hours: e.target.value }, ["hours"])} />
              </div>
              {!showTeam && (
                <div className="col-span-2 min-w-0 lg:col-span-1">
                  <label htmlFor={id("notes")} className={lbl}>ملاحظات</label>
                  <textarea id={id("notes")} rows={1} value={r.notes} aria-invalid={inv("notes")} className="field-input h-auto min-h-11 py-2 leading-6 lg:min-h-10" onChange={(e) => onPatch(r.line, { notes: e.target.value }, ["notes"])} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  },
  (a, b) => a.row === b.row && a.errorKey === b.errorKey && a.dup === b.dup && a.skipped === b.skipped && a.fresh === b.fresh && a.showClient === b.showClient && a.showTeam === b.showTeam,
);
