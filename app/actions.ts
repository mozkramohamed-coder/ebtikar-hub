"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notify } from "@/lib/notify";
import { z } from "zod";
import { requireUser } from "@/lib/data";
import { PKG_PREFIX } from "@/lib/balance";
import { clientLedger } from "@/lib/balance";
import { todayCairo, cairoToIso, money } from "@/lib/format";
import {
  appointmentSchema,
  clientSchema,
  expenseSchema,
  fieldErrors,
  formObject,
  packageSchema,
  paymentSchema,
  profileSchema,
  taskSchema,
  type FieldErrors,
} from "@/lib/validation";
import type { TaskStatus } from "@/lib/types";

export interface ActionState {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  /** القيم المرسلة؛ تُعاد للنموذج عند الخطأ حتى لا يضيع ما كتبه المستخدم */
  values?: Record<string, string>;
  /** يتغير مع كل نجاح ليعيد النموذج ضبط نفسه */
  stamp?: number;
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
  run: (data: z.output<S>, id: string | null) => PromiseLike<{ error: { message: string } | null }>,
  okMessage: string,
): Promise<ActionState> {
  const values = formObject(fd);
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), values, message: "راجع الحقول المحددة باللون الأحمر." };
  const { error } = await run(parsed.data, idOf(fd));
  if (error) return { ...dbError(error.message), values };
  refresh();
  return { ok: true, message: okMessage, stamp: Date.now() };
}

// ---------- العملاء ----------
export async function saveClient(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    clientSchema,
    fd,
    (d, id) => {
      const row = { ...d, monthly_fee: d.billing_type === "monthly" ? d.monthly_fee : null };
      return id ? sb.from("clients").update(row).eq("id", id) : sb.from("clients").insert(row);
    },
    idOf(fd) ? "تم حفظ بيانات العميل." : "تمت إضافة العميل.",
  );
}

export async function archiveClient(id: string, archived: boolean) {
  const { sb } = await requireUser();
  await sb.from("clients").update({ archived }).eq("id", z.string().uuid().parse(id));
  refresh();
}

export async function deleteClient(id: string) {
  const { sb } = await requireUser();
  const { error } = await sb.from("clients").delete().eq("id", z.string().uuid().parse(id));
  refresh();
  return error ? "تعذّر حذف العميل." : null;
}

// ---------- المهام ----------
export async function saveTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireUser();
  return save(
    taskSchema,
    fd,
    async (d, id) => {
      const row = { ...d, price: d.package_id ? 0 : d.price, completed_at: d.status === "done" ? new Date().toISOString() : null };
      if (id) {
        // لا نغيّر تاريخ التسليم لو كانت المهمة مسلّمة بالفعل
        const { data: old } = await sb.from("tasks").select("status, completed_at").eq("id", id).maybeSingle();
        if (old?.status === "done" && d.status === "done") row.completed_at = old.completed_at;
        return sb.from("tasks").update(row).eq("id", id);
      }
      return sb.from("tasks").insert(row);
    },
    idOf(fd) ? "تم حفظ المهمة." : "تمت إضافة المهمة.",
  );
}

export async function setTaskStatus(id: string, status: TaskStatus) {
  const { sb } = await requireUser();
  const s = z.enum(["todo", "doing", "review", "done"]).parse(status);
  const tid = z.string().uuid().parse(id);
  const { data: row, error } = await sb
    .from("tasks")
    .update({ status: s, completed_at: s === "done" ? new Date().toISOString() : null })
    .eq("id", tid)
    .select("client_id, package_id, title")
    .maybeSingle();
  refresh();
  if (error) return "تعذّر تحديث الحالة.";
  if (s === "done" && row && !row.package_id) after(() => deliveredUnpaid(tid, row.client_id, row.title));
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
  const { sb } = await requireUser();
  const { error } = await sb.from("tasks").delete().eq("id", z.string().uuid().parse(id));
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
  await sb
    .from("packages")
    .update({ status: done ? "done" : "active", completed_at: done ? new Date().toISOString() : null })
    .eq("id", z.string().uuid().parse(id));
  refresh();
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
      return id ? sb.from("payments").update(row).eq("id", id) : sb.from("payments").insert(row);
    },
    "تم تسجيل الدفعة.",
  );
}

/** يسجّل دفعة بكامل المتبقي على مهمة أو باقة */
export async function payRemaining(clientId: string, key: string, method: "cash" | "vodafone" | "instapay" | "bank" = "cash") {
  const { sb } = await requireUser();
  const cid = z.string().uuid().parse(clientId);
  const [t, p, k] = await Promise.all([
    sb.from("tasks").select("id, client_id, package_id, price, created_at, status, title, type, hours, due_date, notes, completed_at").eq("client_id", cid),
    sb.from("payments").select("id, client_id, task_id, package_id, amount, method, paid_at, note, created_at").eq("client_id", cid),
    sb.from("packages").select("id, client_id, name, price, status, created_at, completed_at").eq("client_id", cid),
  ]);
  const l = clientLedger(t.data ?? [], (p.data ?? []).map((x) => ({ ...x, amount: Number(x.amount) })), k.data ?? []);
  const remaining = l.taskRemaining.get(key) ?? 0;
  if (remaining <= 0) return "لا يوجد مبلغ متبقٍ على هذا البند.";
  const isPkg = key.startsWith(PKG_PREFIX);
  const { error } = await sb.from("payments").insert({
    client_id: cid,
    amount: remaining,
    method,
    paid_at: todayCairo(),
    task_id: isPkg ? null : key,
    package_id: isPkg ? key.slice(PKG_PREFIX.length) : null,
  });
  refresh();
  return error ? "تعذّر تسجيل الدفعة." : null;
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
