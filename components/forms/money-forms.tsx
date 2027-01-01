"use client";

import { useState, type ReactNode } from "react";
import { deleteEntry, deleteMove, saveBalances, saveEntry, saveMove, saveSalary, saveStaff, undoSalaries } from "@/app/money-actions";
import type { PayrollRow } from "@/lib/accounts";
import { ENTRY_LABELS, METHODS, WALLET_LABELS } from "@/lib/constants";
import { addMonths, fmtMonth, fmtNum, money, monthOf } from "@/lib/format";
import type { CashMove, EntryKind, Method, MoveKind, Payslip, Staff, StaffEntry } from "@/lib/types";
import { normDigits } from "@/lib/validation";
import { useApp } from "../app-context";
import { CheckCard } from "../check-card";
import { ActionForm, Field, Input, Select, Submit } from "../form";
import type { FormDefaults } from "../form-host";
import { MethodField } from "../method-field";
import { toast } from "../toast";

type Saved = { message?: string; id?: string };
/** رسالة النجاح، ومع الجديد زر تراجع */
const done = (onDone: (() => void) | undefined, undo?: (id: string) => Promise<string | null>) => (s: Saved) => {
  const id = s.id;
  toast(
    s.message ?? "تم الحفظ",
    "ok",
    undo && id
      ? {
          label: "تراجع",
          run: async () => {
            const e = await undo(id).catch(() => "تعذّر التراجع.");
            toast(e ?? "تم التراجع", e ? "bad" : "ok");
          },
        }
      : undefined,
  );
  onDone?.();
};
const Footer = ({ children }: { children: ReactNode }) => (
  <div className="sheet-footer">
    <Submit className="btn btn-primary w-full">{children}</Submit>
  </div>
);
const Money = ({ name, value, big, autoFocus }: { name: string; value?: number | null; big?: boolean; autoFocus?: boolean }) => (
  <Input name={name} inputMode="decimal" defaultValue={value ? String(value) : ""} placeholder="٠" dir="ltr" autoFocus={autoFocus} className={`field-input text-right ${big ? "text-lg font-bold" : ""}`} />
);
/** مجموعة خيارات متجاورة تُختار بضغطة */
function Options<T extends string>({ name, label, value, options, onChange, cols = "grid-cols-3" }: { name: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void; cols?: string }) {
  return (
    <div className={`grid gap-2 ${cols}`} role="radiogroup" aria-label={label}>
      {options.map(([k, l]) => (
        <label key={k} className="option">
          <input type="radio" name={name} value={k} defaultChecked={value === k} onChange={() => onChange(k)} className="sr-only" />
          {l}
        </label>
      ))}
    </div>
  );
}

export function StaffForm({ staff, defaults, onDone }: { staff?: Staff; defaults?: FormDefaults; onDone?: () => void }) {
  const { today, team, staff: list } = useApp();
  const taken = new Set(list.filter((s) => s.id !== staff?.id).map((s) => s.member_id));
  const free = team.filter((m) => !taken.has(m.id) && (!m.hidden || m.id === staff?.member_id));
  const [member, setMember] = useState(staff?.member_id ?? defaults?.member ?? "");
  const [name, setName] = useState({ v: staff?.name ?? team.find((m) => m.id === defaults?.member)?.name ?? "", n: 0 });
  return (
    <ActionForm action={saveStaff} schema="staff" className="space-y-5" onSuccess={done(onDone)}>
      {staff && <input type="hidden" name="id" value={staff.id} />}
      {free.length > 0 ? (
        <Field name="member_id" label="حسابه في الفريق" hint="اتركه فارغًا لمن لا حساب له في المنصة.">
          <Select
            name="member_id"
            defaultValue={member}
            onChange={(e) => {
              setMember(e.target.value);
              const m = team.find((x) => x.id === e.target.value);
              if (m) setName((x) => ({ v: m.name, n: x.n + 1 }));
            }}
          >
            <option value="">بلا حساب</option>
            {free.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="member_id" value={member} />
      )}
      <Field name="name" label="الاسم" required>
        <Input key={name.n} name="name" defaultValue={name.v} autoFocus={!name.v} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field name="salary" label="الراتب الشهري (ج.م)" required>
          <Money name="salary" value={staff?.salary} big autoFocus={!!name.v && !staff} />
        </Field>
        <Field name="started_on" label="بداية العمل" required hint="أول شهر يظهر فيه مرتبه.">
          <Input name="started_on" type="date" defaultValue={staff?.started_on ?? `${monthOf(today)}-01`} />
        </Field>
      </div>
      <Field name="title" label="الوظيفة">
        <Input name="title" defaultValue={staff?.title ?? ""} placeholder="مثال: مصمم جرافيك" />
      </Field>
      {member && <CheckCard name="show_slip" checked={staff?.show_slip} title="يرى كشف راتبه في حسابه" text="المصروف والمكافآت والخصومات والسلف. يراه هو وحده، ويصله إشعار عند الصرف." />}
      <Footer>{staff ? "حفظ التعديلات" : "إضافة إلى المرتبات"}</Footer>
    </ActionForm>
  );
}

const ENTRY_HINT: Record<EntryKind, string> = {
  advance: "مال يستلمه الآن، ويُخصم من مرتبه القادم تلقائيًا.",
  bonus: "تُضاف إلى مرتب الشهر الذي تختاره.",
  deduction: "يُطرح من مرتب الشهر الذي تختاره.",
};
export function EntryForm({ entry, defaults, onDone }: { entry?: StaffEntry; defaults?: FormDefaults; onDone?: () => void }) {
  const { staff, today } = useApp();
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? defaults?.entry ?? "advance");
  const [who, setWho] = useState(entry?.staff_id ?? defaults?.staff ?? "");
  const ym = monthOf(today);
  const paid = staff.find((s) => s.id === who)?.paid ?? [];
  const months = [...new Set([addMonths(ym, -1), ym, addMonths(ym, 1), ...(defaults?.month ? [defaults.month] : []), ...(entry ? [entry.month] : [])])].sort();
  const wanted = entry?.month ?? defaults?.month ?? ym;
  const month = paid.includes(wanted) ? (months.find((m) => m > wanted && !paid.includes(m)) ?? wanted) : wanted;
  return (
    <ActionForm action={saveEntry} schema="entry" className="space-y-5" onSuccess={done(onDone, deleteEntry)}>
      {entry && <input type="hidden" name="id" value={entry.id} />}
      {defaults?.request && <input type="hidden" name="request_id" value={defaults.request} />}
      <div>
        <Options name="kind" label="النوع" value={kind} onChange={setKind} options={Object.entries(ENTRY_LABELS) as [EntryKind, string][]} />
        <p className="mt-1.5 text-[13px] text-ink-3">{ENTRY_HINT[kind]}</p>
      </div>
      <Field name="staff_id" label="الموظف" required>
        {entry ? (
          <>
            <input type="hidden" name="staff_id" value={entry.staff_id} />
            <p className="flex h-11 items-center rounded-xl bg-surface-2 px-3.5 font-semibold">{staff.find((s) => s.id === entry.staff_id)?.name ?? "موظف"}</p>
          </>
        ) : (
          <Select name="staff_id" defaultValue={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">اختر الموظف</option>
            {staff.filter((s) => !s.hidden || s.id === who).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field name="amount" label="المبلغ (ج.م)" required>
          <Money name="amount" value={entry?.amount ?? defaults?.amount} big autoFocus={!!who} />
        </Field>
        {kind === "advance" ? (
          <Field name="on_date" label="التاريخ" required>
            <Input name="on_date" type="date" defaultValue={entry?.on_date ?? today} max={today} />
            <input type="hidden" name="month" value={ym} />
          </Field>
        ) : (
          <Field name="month" label="في مرتب" required>
            <Select key={who} name="month" defaultValue={month}>
              {months.map((m) => (
                <option key={m} value={m} disabled={paid.includes(m)}>
                  {fmtMonth(m)}
                  {paid.includes(m) ? " (صُرف)" : ""}
                </option>
              ))}
            </Select>
            <input type="hidden" name="on_date" value={entry?.on_date ?? today} />
          </Field>
        )}
      </div>
      {kind === "advance" && <MethodField value={entry?.method} />}
      <Field name="note" label="السبب">
        <Input name="note" defaultValue={entry?.note ?? ""} placeholder={kind === "advance" ? "اختياري" : kind === "bonus" ? "مثال: إنجاز مشروع قبل موعده" : "مثال: غياب يوم"} />
      </Field>
      <Footer>{entry ? "حفظ التعديلات" : kind === "advance" ? "تسجيل السلفة" : kind === "bonus" ? "إضافة المكافأة" : "إضافة الخصم"}</Footer>
    </ActionForm>
  );
}

export function SalaryForm({ row, slip, onDone }: { row: PayrollRow; slip?: Payslip; onDone?: () => void }) {
  const { today } = useApp();
  const [net, setNet] = useState(row.net);
  const advMax = row.owed + (slip?.advance ?? 0);
  return (
    <ActionForm action={saveSalary} schema="payslip" className="space-y-5" onSuccess={done(onDone, (id) => undoSalaries([id]))}>
      {slip && <input type="hidden" name="id" value={slip.id} />}
      <input type="hidden" name="staff_id" value={row.staff.id} />
      <input type="hidden" name="month" value={row.month} />
      <div
        className="space-y-5"
        onInput={(e) => {
          const fd = new FormData((e.target as HTMLElement).closest("form")!);
          const n = (k: string) => Number(normDigits(String(fd.get(k) ?? ""))) || 0;
          setNet(Math.round((n("base") + n("bonus") - n("deduction") - n("advance")) * 100) / 100);
        }}
      >
        <div className="grid grid-cols-2 gap-4">
          <Field name="base" label="الراتب (ج.م)" required>
            <Input name="base" inputMode="decimal" defaultValue={String(row.base)} dir="ltr" className="field-input text-right" />
          </Field>
          <Field name="bonus" label="مكافآت">
            <Money name="bonus" value={row.bonus} />
          </Field>
          <Field name="deduction" label="خصومات">
            <Money name="deduction" value={row.deduction} />
          </Field>
          {advMax > 0 ? (
            <Field name="advance" label="خصم من السلف" hint={`عليه سلف ${money(advMax)}`}>
              <Money name="advance" value={row.advance} />
            </Field>
          ) : (
            <input type="hidden" name="advance" value="0" />
          )}
        </div>
      </div>
      <p className="flex items-center justify-between rounded-xl bg-navy px-4 py-3 text-white" aria-live="polite">
        <span className="text-sm font-semibold">يستلم</span>
        <span className={`num text-xl font-bold ${net < 0 ? "text-[#ff9d9d]" : ""}`}>{money(net)}</span>
      </p>
      <MethodField value={slip?.method} />
      <div className="grid grid-cols-2 gap-4">
        <Field name="paid_at" label="تاريخ الصرف" required>
          <Input name="paid_at" type="date" defaultValue={slip?.paid_at ?? today} max={today} />
        </Field>
        <Field name="note" label="ملاحظة">
          <Input name="note" defaultValue={slip?.note ?? ""} placeholder="اختياري" />
        </Field>
      </div>
      <Footer>{slip ? "حفظ التعديلات" : "صرف المرتب"}</Footer>
    </ActionForm>
  );
}

const MOVE_HINT: Record<Exclude<MoveKind, "adjust">, string> = {
  income: "دخل ليس من عميل مسجل، مثل بيع معدات. يدخل في الربح.",
  draw: "مال أخذته لنفسك من العمل. لا يُحسب مصروفًا ولا يقلل الربح.",
  deposit: "مال من جيبك أضفته إلى العمل. لا يُحسب دخلًا.",
  transfer: "مثل سحب من البنك إلى النقد. الإجمالي لا يتغير.",
};
export function MoveForm({ move, defaults, onDone }: { move?: CashMove; defaults?: FormDefaults; onDone?: () => void }) {
  const { today } = useApp();
  const [kind, setKind] = useState<keyof typeof MOVE_HINT>(((move?.kind ?? defaults?.move) as keyof typeof MOVE_HINT) || "income");
  return (
    <ActionForm action={saveMove} schema="move" className="space-y-5" onSuccess={done(onDone, deleteMove)}>
      {move && <input type="hidden" name="id" value={move.id} />}
      <div>
        <Options
          name="kind"
          label="نوع الحركة"
          cols="grid-cols-2"
          value={kind}
          onChange={setKind}
          options={[
            ["income", "دخل آخر"],
            ["draw", "سحب لنفسي"],
            ["deposit", "إضافة مال"],
            ["transfer", "تحويل"],
          ]}
        />
        <p className="mt-1.5 text-[13px] text-ink-3">{MOVE_HINT[kind]}</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field name="amount" label="المبلغ (ج.م)" required>
          <Money name="amount" value={move?.amount ?? defaults?.amount} big autoFocus />
        </Field>
        <Field name="moved_at" label="التاريخ" required>
          <Input name="moved_at" type="date" defaultValue={move?.moved_at ?? today} max={today} />
        </Field>
      </div>
      <MethodField labels={WALLET_LABELS} value={move?.method} label={kind === "transfer" || kind === "draw" ? "من" : "إلى"} />
      {kind === "transfer" && <MethodField labels={WALLET_LABELS} name="to_method" value={move?.to_method ?? "bank"} label="إلى" />}
      <Field name="title" label="البيان">
        <Input name="title" defaultValue={move?.title ?? ""} placeholder={kind === "income" ? "مثال: بيع كاميرا قديمة" : "اختياري"} />
      </Field>
      <Footer>{move ? "حفظ التعديلات" : "تسجيل الحركة"}</Footer>
    </ActionForm>
  );
}

export function BalancesForm({ now, onDone }: { now: Record<Method, number>; onDone?: () => void }) {
  return (
    <ActionForm action={saveBalances} schema="balances" className="space-y-5" onSuccess={done(onDone)}>
      <p className="text-sm leading-7 text-ink-2">اكتب ما معك الآن فعلًا في كل مكان. يُسجَّل الفرق تصحيحًا للرصيد، ولا يؤثر في الدخل أو الربح.</p>
      {METHODS.map((m) => (
        <Field key={m} name={m} label={`${WALLET_LABELS[m]} (ج.م)`} hint={`المحسوب من حركاتك: ${fmtNum(now[m], 2)}`}>
          <Money name={m} value={now[m] > 0 ? now[m] : null} />
        </Field>
      ))}
      <Footer>حفظ الأرصدة</Footer>
    </ActionForm>
  );
}
