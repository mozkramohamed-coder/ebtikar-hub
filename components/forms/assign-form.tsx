"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Download, Loader2, PencilLine, RotateCcw, TriangleAlert, UserPlus } from "lucide-react";
import { deliveryFileUrl, getWork, requestChanges, saveAssignment } from "@/app/team-actions";
import { fmtDate, toCairoDate } from "@/lib/format";
import type { Assignment, Task } from "@/lib/types";
import { hasAmount, type DeliveryFile } from "@/lib/work";
import { useApp } from "../app-context";
import { DeliveryCard } from "../delivery-card";
import { ActionForm, Field, Select, Submit, Textarea } from "../form";
import { Skeleton } from "../skeleton";
import { changeStatus } from "../task-row";
import { toast } from "../toast";
import { Empty } from "../ui";

/** حقول الإسناد، مشتركة بين نموذج المهمة ونافذة الإسناد */
export function AssignFields({ assignment, notes, title }: { assignment?: Assignment; notes?: string | null; title?: string }) {
  const { team } = useApp();
  const [who, setWho] = useState(assignment?.member_id ?? "");
  const [brief, setBrief] = useState(assignment?.brief ?? "");
  const shows = hasAmount(brief) ? "التعليمات" : title && hasAmount(title) ? "العنوان" : "";
  return (
    <>
      <Field name="assignee" label="المسؤول عن التنفيذ">
        <Select name="assignee" defaultValue={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">أنا</option>
          {team
            .filter((m) => !m.hidden || m.id === assignment?.member_id)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.hidden ? " (موقوف)" : ""}
              </option>
            ))}
        </Select>
      </Field>
      {who && (
        <>
          <Field name="brief" label="تعليمات للموظف" hint="هذا ما يراه الموظف مع العنوان والموعد. السعر وملاحظاتك الخاصة لا تظهر له.">
            <Textarea name="brief" rows={4} defaultValue={assignment?.brief ?? ""} onInput={(e) => setBrief(e.currentTarget.value)} placeholder="المطلوب بالتفصيل، المقاسات، روابط الملفات…" />
            {shows && (
              <p role="status" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-semibold text-warn-ink">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> في {shows} مبلغ سيراه الموظف. احذفه إن كان يخص حساباتك.
              </p>
            )}
            {/* النسخ بقرار منك: الملاحظات خاصة، فلا تُملأ تلقائيًا */}
            {!assignment && notes && (
              <button
                type="button"
                className="link mt-1.5 text-[13px]"
                onClick={() => {
                  const el = document.querySelector<HTMLTextAreaElement>("dialog[open] #f-brief");
                  if (!el) return;
                  el.value = notes;
                  el.dispatchEvent(new Event("input", { bubbles: true }));
                }}
              >
                نسخ ملاحظات المهمة هنا
              </button>
            )}
          </Field>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="show_client" defaultChecked={assignment?.show_client} className="size-5 accent-[color:var(--color-b-600)]" />
            إظهار اسم العميل للموظف
          </label>
        </>
      )}
    </>
  );
}

type Work = Exclude<Awaited<ReturnType<typeof getWork>>, { error: string }>;

export function AssignPanel({ task, onDone }: { task: Task; onDone: () => void }) {
  const { team } = useApp();
  const [work, setWork] = useState<Work | { error: string } | null>(null);
  const [edit, setEdit] = useState(!task.assignment);
  const load = useCallback(() => {
    setWork(null);
    getWork(task.id).then(setWork, () => setWork({ error: "تعذّر الاتصال. تحقق من الشبكة." }));
  }, [task.id]);
  useEffect(load, [load]);

  if (!team.length && !task.assignment)
    return (
      <Empty
        icon={UserPlus}
        title="أضف موظفك الأول"
        text="أنشئ له حسابًا، ثم أسند إليه المهام ليراها ويسلّمها من هاتفه."
        action={
          <Link href="/team?new=1" className="btn btn-primary" onClick={onDone}>
            إضافة موظف
          </Link>
        }
      />
    );

  return (
    <div className="space-y-6 pb-5">
      <div>
        <p className="font-bold break-words">{task.title}</p>
        <p className="mt-0.5 text-sm text-ink-3">{task.due_date ? `موعد التسليم: ${fmtDate(task.due_date)}` : "بلا موعد نهائي. حدّده من «تعديل» ليظهر للموظف."}</p>
      </div>

      {task.assignment && (
        <section aria-label="التسليمات">
          <h3 className="mb-3 font-bold">التسليمات</h3>
          {!work ? (
            <div role="status" aria-label="جارٍ التحميل" className="rounded-2xl border border-line p-3.5">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="mt-3 h-11 w-full" rounded="rounded-xl" />
            </div>
          ) : "error" in work ? (
            <p role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-bad-bg p-3.5 text-sm text-bad-ink">
              {work.error}
              <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
                <RotateCcw className="size-4" aria-hidden /> إعادة المحاولة
              </button>
            </p>
          ) : work.deliveries.length === 0 ? (
            <p className="rounded-2xl bg-page p-4 text-sm leading-7 text-ink-2">
              لم يسلّم {task.assignment.name} شيئًا بعد. {work.seen_at ? `فتح المهمة يوم ${fmtDate(toCairoDate(work.seen_at))}.` : "لم يفتح المهمة بعد."} ستصلك إشعارات فور التسليم.
            </p>
          ) : (
            <div className="space-y-3">
              {work.deliveries.map((d, i) => (
                <DeliveryCard key={d.id} d={d} title={d.by ? `من ${d.by}` : "من موظف سابق"} fileAction={(f) => <DownloadFile id={d.id} f={f} />}>
                  {i === 0 && task.status !== "done" && !d.feedback_at && <Review id={d.id} task={task} onDone={onDone} />}
                </DeliveryCard>
              ))}
            </div>
          )}
        </section>
      )}

      {edit ? (
        <ActionForm
          action={saveAssignment}
          schema="assign"
          className="space-y-5"
          onSuccess={(s) => {
            toast(s.message ?? "تم الحفظ");
            onDone();
          }}
        >
          <input type="hidden" name="id" value={task.id} />
          <AssignFields assignment={task.assignment} notes={task.notes} title={task.title} />
          <Submit className="btn btn-primary w-full">{task.assignment ? "حفظ الإسناد" : "إسناد المهمة"}</Submit>
        </ActionForm>
      ) : (
        <button type="button" className="btn btn-secondary w-full" onClick={() => setEdit(true)}>
          <PencilLine className="size-[18px]" aria-hidden /> تعديل التعليمات أو تغيير الموظف
        </button>
      )}
    </div>
  );
}

function DownloadFile({ id, f }: { id: string; f: DeliveryFile }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn !text-b-700"
      aria-label={`تنزيل ${f.name}`}
      title="تنزيل"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await deliveryFileUrl(id, f.path).catch(() => ({ error: "تعذّر الاتصال. لم يُنزَّل الملف." }));
        setBusy(false);
        if ("error" in r) toast(r.error, "bad");
        else window.location.assign(r.url); // الملف يأتي مرفقًا للتنزيل فلا تُغادر الصفحة
      }}
    >
      {busy ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Download className="size-[18px]" aria-hidden />}
    </button>
  );
}

function Review({ id, task, onDone }: { id: string; task: Task; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!asking)
    return (
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm !h-10"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await changeStatus(task, "done");
            onDone();
          }}
        >
          <Check className="size-4" aria-hidden /> اعتماد
        </button>
        <button type="button" className="btn btn-secondary btn-sm !h-10" disabled={busy} onClick={() => setAsking(true)}>
          <PencilLine className="size-4" aria-hidden /> طلب تعديل
        </button>
      </div>
    );
  return (
    <div className="mt-3">
      <label htmlFor={`fb-${id}`} className="mb-1.5 block text-sm font-semibold">
        ما المطلوب تعديله؟
      </label>
      <textarea id={`fb-${id}`} rows={3} maxLength={2000} autoFocus value={text} onChange={(e) => setText(e.target.value)} className="field-input h-auto py-2.5 leading-7" placeholder="اكتب الملاحظات بوضوح ليعرف الموظف ما يغيّره" />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy || !text.trim()}
          onClick={async () => {
            setBusy(true);
            const e = await requestChanges(id, text).catch(() => "تعذّر الاتصال. لم تُرسل الملاحظات.");
            setBusy(false);
            if (e) return toast(e, "bad");
            toast("أُرسلت الملاحظات إلى الموظف");
            onDone();
          }}
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} إرسال للموظف
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsking(false)}>
          إلغاء
        </button>
      </div>
    </div>
  );
}
