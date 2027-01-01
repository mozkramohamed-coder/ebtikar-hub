"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notify } from "@/lib/notify";
import { z } from "zod";
import { getData, requireUser } from "@/lib/data";
import { dueSubscriptions, missingFixed, subscriptionName } from "@/lib/recurring";
import { clientLedger, PKG_PREFIX } from "@/lib/balance";
import { cairoToIso, money } from "@/lib/format";
import {
  appointmentSchema,
  CLIENT_EXTRA,
  clientSchema,
  expenseSchema,
  fieldErrors,
  formObject,
  packageSchema,
  paymentSchema,
  profileSchema,
  taskFormSchema,
  type FieldErrors,
} from "@/lib/validation";
import { dropLogo, storeLogo } from "@/lib/client-files";
import { strategyKey } from "@/lib/strategy";
import { assignTask, notifyApproved, purgeTaskFiles } from "@/lib/team";
import type { TaskStatus } from "@/lib/types";

export interface ActionState {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  /** القيم المرسلة؛ تُعاد للنموذج عند الخطأ حتى لا يضيع ما كتبه المستخدم */
  values?: Record<string, string>;
  /** يتغير مع كل نجاح ليعيد النموذج ضبط نفسه */
  stamp?: number;
  /** معرّف الصف المضاف، لزر «تراجع» */
  id?: string;
}

const DB_ERRORS: Record<string, string> = {
  client_not_found: "العميل غير موجود أو حُذف.",
  package_not_found: "الباقة غير موجودة أو حُذفت.",
  task_not_found: "المهمة غير موجودة أو حُذفت.",
};

function dbError(message: string): ActionState {
  const key = Object.keys(DB_ERRORS).find((k) => message.includes(k));
  return { ok: false, message: key ? DB_ERRORS[key] : "تعذّر الحفظ. تحقق من اتصالك وحاول مرة أخرى." };
}

function refresh() {
  revalidatePath("/", "layout");
}

const idOf = (fd: FormData) => {
  const v = fd.get("id");
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};

async function save<S extends z.ZodTypeAny>(
  schema: S,
  fd: FormData,
  run: (data: z.output<S>, id: string | null) => PromiseLike<{ error: { message: string; show?: boolean } | null; data?: unknown }>,
  okMessage: string,
): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), values, message: "راجع الحقول المحددة باللون الأحمر." };
  const { error, data } = await run(parsed.data, idOf(fd));
  if (error) return { ...(error.show ? { ok: false, message: error.message } : dbError(error.message)), values };
  refresh();
  return { ok: true, message: okMessage, stamp: Date.now(), id: (data as { id?: string } | null | undefined)?.id };
}

// ---------- العملاء ----------
export async function saveClient(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb, user } = await requireUser();
  const extra = fd.has("about"); // الحقول الجديدة تظهر بعد تشغيل 005_clients_strategy.sql فقط
  return save(
    clientSchema,
    fd,
    async (d, id) => {
      const row: Record<string, unknown> = { ...d, monthly_fee: d.billing_type === "monthly" ? d.monthly_fee : null };
      if (!extra) {
        for (const k of CLIENT_EXTRA) delete row[k];
        return id ? sb.from("clients").update(row).eq("id", id) : sb.from("clients").insert(row);
      }
      const file = fd.get("logo");
      const fresh = file instanceof File && file.size > 0;
      const change = fresh || fd.get("logo_remove") === "1";
      const old = id && change ? (await sb.from("clients").select("logo_path").eq("id", id).maybeSingle()).data?.logo_path : null;
      if (fresh) {
        const r = await storeLogo(user.id, file);
        if ("error" in r) return { error: { message: r.error, show: true } };
        row.logo_path = r.path;
      } else if (change) row.logo_path = null;
      const res = id ? await sb.from("clients").update(row).eq("id", id) : await sb.from("clients").insert(row);
      // فشل الحفظ: نحذف ما رفعناه. نجح: نحذف الشعار السابق
      if (change) dropLogo(user.id, res.error ? (row.logo_path as string | null) : old);
      return res;
    },
    idOf(fd) ? "تم حفظ بيانات العميل." : "تمت إضافة العميل.",
  );
}

export async function archiveClient(id: string, archived: boolean) {
  const { sb } = await requireUser();
  const { error } = await sb.from("clients").update({ archived }).eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر تحديث العميل." : null;
}

export async function deleteClient(id: string) {
  const { sb, user } = await requireUser();
  const cid = z.string().uuid().parse(id);
  const [{ data: own }, { data: c }] = await Promise.all([sb.from("tasks").select("id").eq("client_id", cid), sb.from("clients").select("logo_path").eq("id", cid).maybeSingle()]);
  const { error } = await sb.from("clients").delete().eq("id", cid);
  if (!error) {
    purgeTaskFiles(user.id, [...(own ?? []).map((t) => t.id), strategyKey(cid)]);
    dropLogo(user.id, c?.logo_path);
  }
  refresh();
  return error ? "تعذّر حذف العميل." : null;
}

// ---------- المهام ----------
export async function saveTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  const withTeam = fd.has("assignee"); // الحقل يظهر فقط عند وجود فريق
  let note = "";
  const res = await save(
    taskFormSchema,
    fd,
    async ({ assignee, brief, show_client, ...d }, id) => {
      const row = { ...d, price: d.package_id ? 0 : d.price, completed_at: d.status === "done" ? new Date().toISOString() : null };
      let oldDue: string | null | undefined;
      let approved = false;
      if (id) {
        // لا نغيّر تاريخ التسليم لو كانت المهمة مسلّمة بالفعل
        const { data: old } = await sb.from("tasks").select("status, completed_at, due_date").eq("id", id).maybeSingle();
        if (old?.status === "done" && d.status === "done") row.completed_at = old.completed_at;
        oldDue = old?.due_date;
        approved = !!old && old.status !== "done" && d.status === "done";
      }
      const r = id ? await sb.from("tasks").update(row).eq("id", id).select("id").maybeSingle() : await sb.from("tasks").insert(row).select("id").single();
      if (r.error) return r;
      if (!r.data) return { error: { message: "task_not_found" } };
      const tid = r.data.id as string;
      if (withTeam) {
        // المهمة حُفظت بالفعل؛ فشل الإسناد لا يُرجع النموذج حتى لا تُضاف مرتين
        if (await assignTask(sb, tid, { assignee, brief, show_client }, oldDue)) note = " لكن تعذّر إسنادها للموظف؛ حاول من قائمة المهمة.";
        else if (approved) after(() => notifyApproved(sb, tid));
      }
      return r;
    },
    idOf(fd) ? "تم حفظ المهمة." : "تمت إضافة المهمة.",
  );
  return res.ok && note ? { ...res, message: `${idOf(fd) ? "حُفظت المهمة،" : "أُضيفت المهمة،"}${note}` } : res;
}

/** يغيّر الحالة. completedAt يُمرَّر عند «تراجع» فقط ليعود تاريخ التسليم الأصلي كما كان. */
export async function setTaskStatus(id: string, status: TaskStatus, completedAt?: string | null) {
  const { sb } = await requireUser();
  const s = z.enum(["todo", "doing", "review", "done"]).parse(status);
  const tid = z.string().uuid().parse(id);
  const at = completedAt && !Number.isNaN(Date.parse(completedAt)) ? completedAt : new Date().toISOString();
  let q = sb.from("tasks").update({ status: s, completed_at: s === "done" ? at : null }).eq("id", tid);
  if (s === "done") q = q.neq("status", "done"); // المسلَّمة أصلًا تحتفظ بتاريخ تسليمها
  const { data: row, error } = await q.select("client_id, package_id, title").maybeSingle();
  refresh();
  if (error) return "تعذّر تحديث الحالة.";
  if (s === "done" && row && completedAt === undefined)
    after(() => Promise.all([row.package_id ? null : deliveredUnpaid(tid, row.client_id, row.title), notifyApproved(sb, tid)]));
  return null;
}

/** بعد تسليم مهمة عليها مبلغ متبقٍ: تذكير داخل المنصة وعلى الجوال بتحصيله */
async function deliveredUnpaid(taskId: string, clientId: string, title: string) {
  const { sb, user } = await requireUser();
  const [t, p, k, c] = await Promise.all([
    sb.from("tasks").select("id, client_id, package_id, price, created_at, status, title, type, hours, due_date, notes, completed_at").eq("client_id", clientId),
    sb.from("payments").select("id, client_id, task_id, package_id, amount, method, paid_at, note, created_at").eq("client_id", clientId),
    sb.from("packages").select("id, client_id, name, price, status, created_at, completed_at").eq("client_id", clientId),
    sb.from("clients").select("name").eq("id", clientId).maybeSingle(),
  ]);
  const n = <T extends object>(rows: T[] | null, key: keyof T) => (rows ?? []).map((r) => ({ ...r, [key]: Number(r[key]) }));
  const left = clientLedger(n(t.data, "price"), n(p.data, "amount"), n(k.data, "price")).taskRemaining.get(taskId) ?? 0;
  if (left <= 0 || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  await notify({
    userId: user.id,
    kind: "unpaid",
    title: "تم التسليم، والمبلغ لم يُحصَّل بالكامل",
    body: `${title} — ${c.data?.name ?? ""}: متبقٍ ${money(left)}`,
    url: `/clients/${clientId}`,
    dedupeKey: `unpaid:${taskId}`,
    email: false,
  });
}

export async function deleteTask(id: string) {
  const { sb, user } = await requireUser();
  const tid = z.string().uuid().parse(id);
  const { error } = await sb.from("tasks").delete().eq("id", tid);
  if (!error) purgeTaskFiles(user.id, [tid]);
  refresh();
  return error ? "تعذّر حذف المهمة." : null;
}

// ---------- الباقات ----------
export async function savePackage(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    packageSchema,
    fd,
    (d, id) => (id ? sb.from("packages").update(d).eq("id", id) : sb.from("packages").insert(d)),
    idOf(fd) ? "تم حفظ الباقة." : "تمت إضافة الباقة.",
  );
}

export async function setPackageStatus(id: string, done: boolean) {
  const { sb } = await requireUser();
  const { error } = await sb
    .from("packages")
    .update({ status: done ? "done" : "active", completed_at: done ? new Date().toISOString() : null })
    .eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر تحديث الباقة." : null;
}

/** ينشئ باقة هذا الشهر للعملاء الشهريين الذين لم تُنشأ لهم بعد. يرجّع معرّفات ما أُنشئ (للتراجع). */
export async function createSubscriptions(clientIds: string[]): Promise<{ error?: string; ids: string[] }> {
  const { sb } = await requireUser();
  const d = await getData();
  const want = new Set(z.array(z.string().uuid()).max(500).parse(clientIds));
  // نعيد الحساب على الخادم حتى لا يُكرَّر اشتراك أُنشئ من جهاز آخر
  const rows = dueSubscriptions(d.clients, d.packages, d.today)
    .filter((c) => want.has(c.id))
    .map((c) => ({ client_id: c.id, name: subscriptionName(d.today), price: c.monthly_fee }));
  if (!rows.length) return { ids: [], error: "اشتراكات هذا الشهر مسجلة بالفعل." };
  const { data, error } = await sb.from("packages").insert(rows).select("id");
  refresh();
  return error ? { ids: [], error: "تعذّر إنشاء الاشتراكات." } : { ids: (data ?? []).map((x) => x.id as string) };
}

export async function undoSubscriptions(ids: string[]) {
  const { sb } = await requireUser();
  const { error } = await sb.from("packages").delete().in("id", z.array(z.string().uuid()).max(500).parse(ids));
  refresh();
  return error ? "تعذّر التراجع." : null;
}

export async function deletePackage(id: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("packages").delete().eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر حذف الباقة." : null;
}

// ---------- الدفعات ----------
export async function savePayment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    paymentSchema,
    fd,
    (d, id) => {
      const { target, ...rest } = d;
      const row = {
        ...rest,
        task_id: target && !target.startsWith(PKG_PREFIX) && target !== "general" ? target : null,
        package_id: target.startsWith(PKG_PREFIX) ? target.slice(PKG_PREFIX.length) : null,
      };
      return id ? sb.from("payments").update(row).eq("id", id) : sb.from("payments").insert(row).select("id").single();
    },
    idOf(fd) ? "تم حفظ الدفعة." : "تم تسجيل الدفعة.",
  );
}

export async function deletePayment(id: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("payments").delete().eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر حذف الدفعة." : null;
}

// ---------- المصروفات ----------
export async function saveExpense(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    expenseSchema,
    fd,
    (d, id) => (id ? sb.from("expenses").update(d).eq("id", id) : sb.from("expenses").insert(d)),
    "تم حفظ المصروف.",
  );
}

/** يسجّل المصروفات الثابتة من الشهر الماضي التي لم تُسجَّل هذا الشهر */
export async function repeatFixedExpenses(): Promise<{ error?: string; ids: string[] }> {
  const { sb } = await requireUser();
  const d = await getData();
  const rows = missingFixed(d.expenses, d.today);
  if (!rows.length) return { ids: [], error: "مصروفات هذا الشهر الثابتة مسجلة بالفعل." };
  const { data, error } = await sb.from("expenses").insert(rows).select("id");
  refresh();
  return error ? { ids: [], error: "تعذّر تسجيل المصروفات." } : { ids: (data ?? []).map((x) => x.id as string) };
}

export async function undoExpenses(ids: string[]) {
  const { sb } = await requireUser();
  const { error } = await sb.from("expenses").delete().in("id", z.array(z.string().uuid()).max(500).parse(ids));
  refresh();
  return error ? "تعذّر التراجع." : null;
}

export async function deleteExpense(id: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("expenses").delete().eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر حذف المصروف." : null;
}

// ---------- المواعيد ----------
export async function saveAppointment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    appointmentSchema,
    fd,
    (d, id) => {
      // الوقت المُدخل بتوقيت القاهرة (UTC+2 شتاءً / +3 صيفًا)
      const starts_at = cairoToIso(d.date!, d.time);
      const row = { title: d.title, client_id: d.client_id, notes: d.notes, starts_at };
      return id ? sb.from("appointments").update(row).eq("id", id) : sb.from("appointments").insert(row);
    },
    "تم حفظ الموعد.",
  );
}


export async function deleteAppointment(id: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("appointments").delete().eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر حذف الموعد." : null;
}

// ---------- الملف الشخصي ----------
export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb, user } = await requireUser();
  return save(
    profileSchema,
    fd,
    (d) => sb.from("profiles").upsert({ id: user.id, ...d, monthly_goal: d.monthly_goal || null }),
    "تم حفظ الإعدادات.",
  );
}
