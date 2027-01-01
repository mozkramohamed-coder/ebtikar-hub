"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/data";
import { fetchAll } from "@/lib/fetch-all";
import { todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { MAX_BULK, norm, notesOf } from "@/lib/quick-tasks";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readTaskSheet } from "@/lib/task-sheet";
import { notifyAssigned, purgeTaskFiles, tableMissing } from "@/lib/team";
import { fieldErrors, taskFormSchema } from "@/lib/validation";

/** يقرأ الملف ويرجّع جدوله للمراجعة، ومعه معرّف العميل إن كان قالبًا خاصًا به. لا يحفظ شيئًا. */
export async function readTasksFile(fd: FormData): Promise<{ rows?: string[][]; client?: string; error?: string }> {
  await requireUser();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "الملف فارغ. اختر ملفًا آخر." };
  if (file.size > 3 * 1024 * 1024) return { error: "حجم الملف أكبر من ٣ ميجابايت." };
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: "الملف يجب أن يكون بصيغة xlsx أو csv. إن كان بصيغة xls فاحفظه من إكسل بصيغة xlsx أولًا." };
  try {
    const sheet = await readTaskSheet(file.name, await file.arrayBuffer(), todayCairo());
    return sheet ?? { error: "لم نجد عمودًا باسم «المهمة». نزّل القالب واستخدم عناوين أعمدته." };
  } catch {
    return { error: "تعذّرت قراءة الملف. تأكد أنه ملف سليم وغير محمي بكلمة مرور." };
  }
}

const itemSchema = z.object({
  /** يولّده المتصفح: إعادة الإرسال بعد انقطاع الشبكة لا تكرّر المهمة */
  id: z.string().uuid(),
  client: z.string().trim().max(80),
  client_id: z.string(),
  package_id: z.string(),
  title: z.string(),
  type: z.string(),
  status: z.string(),
  price: z.string(),
  hours: z.string(),
  due_date: z.string(),
  notes: z.string(),
  /** الموظف المسؤول، أو فارغ */
  assignee: z.string().default(""),
  brief: z.string().default(""),
});
export type BulkItem = z.input<typeof itemSchema>;
type Item = z.output<typeof itemSchema>;
export interface BulkResult {
  error?: string;
  ids: string[];
  /** العملاء الذين أُنشئوا مع المهام، لزر «تراجع» */
  clientIds: string[];
  /** عدد الموظفين الذين وصلهم إشعار */
  told: number;
}

const fail = (error: string): BulkResult => ({ error, ids: [], clientIds: [], told: 0 });

/** إشعار الدفعة الواحدة: يمنع تكراره عند إعادة الإرسال، ويُحذف به عند «تراجع» */
const batchKey = (firstId: string) => `bulk:${firstId}`;

/** يحفظ كل المهام معًا أو لا يحفظ شيئًا، وينشئ العملاء الجدد المذكورين فيها، ويسند كل مهمة إلى موظفها */
export async function addTasks(input: BulkItem[], showClient = false): Promise<BulkResult> {
  const { sb } = await requireUser();
  const list = z.array(itemSchema).min(1).max(MAX_BULK).safeParse(input);
  if (!list.success) return fail(`تعذّر الحفظ. الحد الأقصى ${count(MAX_BULK, "task")} في المرة الواحدة.`);

  const wanted = [...new Set(list.data.map((t) => t.assignee).filter(Boolean))];
  const [{ rows: found, error: readError }, staff] = await Promise.all([
    fetchAll<{ id: string; name: string }>((a, b) => sb.from("clients").select("id, name").order("id").range(a, b)).then(
      (rows) => ({ rows, error: false }),
      () => ({ rows: [], error: true }),
    ),
    wanted.length ? sb.from("members").select("id").eq("active", true).in("id", wanted) : { data: [], error: null },
  ]);
  if (readError || staff.error) return fail("تعذّر الاتصال بقاعدة البيانات. لم تُضف أي مهمة.");
  if ((staff.data ?? []).length !== wanted.length) return fail("أحد الموظفين أُوقف أو حُذف. حدّث الصفحة وحاول مرة أخرى. لم تُضف أي مهمة.");
  const byName = new Map(found.map((c) => [norm(c.name), c.id]));

  // العملاء الجدد: اسم واحد مهما تكرر
  const fresh = new Map<string, { id: string; name: string }>();
  const clientOf = (t: Item) => {
    if (t.client_id) return t.client_id;
    const k = norm(t.client);
    if (!k) return "";
    const known = byName.get(k) ?? fresh.get(k)?.id;
    if (known) return known;
    const c = { id: crypto.randomUUID(), name: t.client.replace(/\s+/g, " ") };
    fresh.set(k, c);
    return c.id;
  };

  const now = Date.now();
  const rows: (Omit<z.output<typeof taskFormSchema>, "assignee" | "brief" | "show_client"> & { id: string; created_at: string; completed_at: string | null })[] = [];
  const assigns = [];
  for (const [i, t] of list.data.entries()) {
    const p = taskFormSchema.safeParse({ ...t, notes: notesOf(t), client_id: clientOf(t) });
    if (!p.success) return fail(`«${t.title.slice(0, 40)}»: ${Object.values(fieldErrors(p.error))[0]}`);
    const { assignee, brief, show_client: _, ...d } = p.data;
    if (assignee) assigns.push({ task_id: t.id, member_id: assignee, brief, show_client: showClient === true });
    rows.push({
      ...d,
      id: t.id,
      price: d.package_id ? 0 : d.price,
      created_at: new Date(now - i).toISOString(), // يحفظ ترتيب القائمة
      completed_at: d.status === "done" ? new Date(now).toISOString() : null,
    });
  }

  const clients = [...fresh.values()];
  if (clients.length) {
    const { error } = await sb.from("clients").insert(clients.map((c) => ({ ...c, billing_type: "piece" })));
    if (error) return fail("تعذّرت إضافة العملاء الجدد. لم تُضف أي مهمة.");
  }
  const { error } = await sb.from("tasks").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (error) {
    if (clients.length) await sb.from("clients").delete().in("id", clients.map((c) => c.id));
    revalidatePath("/", "layout");
    return fail(/client_not_found|package_not_found/.test(error.message) ? "أحد العملاء أو الباقات حُذف. حدّث الصفحة وحاول مرة أخرى. لم تُضف أي مهمة." : "تعذّر الحفظ. لم تُضف أي مهمة؛ حاول مرة أخرى.");
  }
  if (assigns.length) {
    const { error } = await sb.from("task_assignments").upsert(assigns, { onConflict: "task_id", ignoreDuplicates: true });
    if (error) {
      await sb.from("tasks").delete().in("id", rows.map((r) => r.id));
      if (clients.length) await sb.from("clients").delete().in("id", clients.map((c) => c.id));
      revalidatePath("/", "layout");
      return fail("تعذّر إسناد المهام للموظفين. لم تُضف أي مهمة؛ حاول مرة أخرى.");
    }
  }
  // المسلَّمة لا تحتاج إشعارًا، وكل موظف تصله رسالة واحدة بكل مهامه
  const open = new Map(rows.filter((r) => r.status !== "done").map((r) => [r.id, r]));
  const perMember = Map.groupBy(assigns.filter((a) => open.has(a.task_id)), (a) => a.member_id);
  if (perMember.size && process.env.SUPABASE_SERVICE_ROLE_KEY)
    after(async () => {
      // بالتتابع: خدمة البريد ترفض الدفعات المتزامنة
      for (const [member, list] of perMember) await notifyAssigned(member, list.map((a) => open.get(a.task_id)!), batchKey(rows[0].id));
    });
  revalidatePath("/", "layout");
  return { ids: rows.map((r) => r.id), clientIds: clients.map((c) => c.id), told: perMember.size };
}

/** يحذف ما أُضيف للتو، ومعه العملاء الجدد إن لم يُسجَّل لهم شيء آخر */
export async function undoTasks(ids: string[], clientIds: string[]): Promise<string | null> {
  const { sb, user } = await requireUser();
  const uuids = z.array(z.string().uuid()).max(MAX_BULK);
  const { data: gone, error } = await sb.from("tasks").delete().in("id", uuids.parse(ids)).select("id");
  // المفتاح من مهمة حُذفت فعلًا، فلا يحذف أحد إشعارات دفعة غيره
  const first = gone?.find((t) => t.id === ids[0])?.id;
  if (first && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    after(async () => void (await supabaseAdmin().from("notifications").delete().eq("dedupe_key", batchKey(first))));
    purgeTaskFiles(user.id, gone!.map((t) => t.id));
  }
  const cl = uuids.parse(clientIds);
  if (!error && cl.length) {
    const used = await Promise.all((["tasks", "payments", "packages", "appointments"] as const).map((t) => sb.from(t).select("client_id").in("client_id", cl)));
    if (!used.some((u) => u.error)) {
      const busy = new Set(used.flatMap((u) => (u.data ?? []).map((x) => x.client_id as string)));
      const free = cl.filter((id) => !busy.has(id));
      if (free.length) await sb.from("clients").delete().in("id", free);
    }
  }
  revalidatePath("/", "layout");
  return error ? "تعذّر التراجع. احذف المهام من صفحة المهام." : null;
}

// ---------- المهام المحددة ----------
const MAX_PICK = 1000;
/** المعرّفات تُرسل في رابط الطلب، فنقسمها حتى لا يطول */
const parts = <T>(xs: T[], size = 150): T[][] => Array.from({ length: Math.ceil(xs.length / size) }, (_, i) => xs.slice(i * size, (i + 1) * size));
const pickedIds = z.array(z.string().uuid()).min(1).max(MAX_PICK);
const TOO_MANY = `الحد الأقصى ${count(MAX_PICK, "task")} في المرة الواحدة.`;

const snapshotSchema = z.object({
  tasks: z
    .array(
      z.object({
        id: z.string().uuid(),
        client_id: z.string().uuid(),
        package_id: z.string().uuid().nullable(),
        title: z.string().max(160),
        type: z.string().max(40),
        status: z.enum(["todo", "doing", "review", "done"]),
        price: z.number(),
        hours: z.number(),
        due_date: z.string().nullable(),
        notes: z.string().max(2000).nullable(),
        created_at: z.string(),
        completed_at: z.string().nullable(),
      }),
    )
    .max(MAX_PICK),
  assigns: z.array(z.object({ task_id: z.string().uuid(), member_id: z.string().uuid(), brief: z.string().max(4000).nullable(), show_client: z.boolean(), assigned_at: z.string(), seen_at: z.string().nullable() })).max(MAX_PICK),
  payments: z.array(z.object({ id: z.string().uuid(), task_id: z.string().uuid() })),
});
type Snapshot = z.infer<typeof snapshotSchema>;

/** يحذف المهام المحددة. undo نسخة منها لزر «تراجع»، ولا تُعطى إن كان فيها ما سلّمه موظف لأن ملفاته تُحذف نهائيًا */
export async function deleteTasks(input: string[]): Promise<{ n: number; error?: string; undo?: Snapshot }> {
  const { sb, user } = await requireUser();
  const ids = pickedIds.safeParse(input);
  if (!ids.success) return { n: 0, error: TOO_MANY };
  const undo: Snapshot = { tasks: [], assigns: [], payments: [] };
  let whole = true;
  const reads = await Promise.all(
    parts(ids.data).map((p) =>
      Promise.all([
        sb.from("tasks").select("id, client_id, package_id, title, type, status, price, hours, due_date, notes, created_at, completed_at").in("id", p),
        sb.from("task_assignments").select("task_id, member_id, brief, show_client, assigned_at, seen_at").in("task_id", p),
        sb.from("payments").select("id, task_id").in("task_id", p),
        sb.from("task_deliveries").select("id").in("task_id", p).limit(1),
      ]),
    ),
  );
  for (const [t, a, pay, sent] of reads) {
    if (t.error || pay.error || [a.error, sent.error].some((e) => e && !tableMissing(e)) || sent.data?.length) whole = false;
    undo.tasks.push(...((t.data ?? []) as Snapshot["tasks"]));
    undo.assigns.push(...((a.data ?? []) as Snapshot["assigns"]));
    undo.payments.push(...((pay.data ?? []) as Snapshot["payments"]));
  }

  const gone: string[] = [];
  let failed = false;
  for (const p of parts(ids.data)) {
    const { data, error } = await sb.from("tasks").delete().in("id", p).select("id");
    if ((failed = !!error)) break;
    gone.push(...data!.map((t) => t.id as string));
  }
  purgeTaskFiles(user.id, gone);
  revalidatePath("/", "layout");
  if (failed) return { n: gone.length, error: gone.length ? `حُذفت ${count(gone.length, "task")} فقط. حاول حذف الباقي مرة أخرى.` : "تعذّر الحذف. لم تُحذف أي مهمة." };
  if (!gone.length) return { n: 0, error: "هذه المهام محذوفة بالفعل." };
  return { n: gone.length, undo: whole ? undo : undefined };
}

/** يعيد ما حذفه deleteTasks: المهام بتواريخها وموظفيها وربط دفعاتها */
export async function restoreTasks(input: Snapshot): Promise<string | null> {
  const { sb } = await requireUser();
  const s = snapshotSchema.safeParse(input);
  if (!s.success || !s.data.tasks.length) return "تعذّر التراجع.";
  const { error } = await sb.from("tasks").upsert(s.data.tasks, { onConflict: "id", ignoreDuplicates: true });
  if (error) return "تعذّر التراجع. لم تعد المهام.";
  const rest = await Promise.all([
    s.data.assigns.length ? sb.from("task_assignments").upsert(s.data.assigns, { onConflict: "task_id", ignoreDuplicates: true }) : { error: null },
    ...s.data.payments.map((p) => sb.from("payments").update({ task_id: p.task_id }).eq("id", p.id)),
  ]);
  revalidatePath("/", "layout");
  return rest.some((r) => r.error) ? "عادت المهام، لكن تعذّرت استعادة بعض الإسناد أو ربط الدفعات." : null;
}

const placeSchema = z.array(z.object({ id: z.string().uuid(), client_id: z.string().uuid(), package_id: z.string().uuid().nullable() })).max(MAX_PICK);
type Places = z.infer<typeof placeSchema>;

/** ينقل المهام إلى عميل آخر. الباقة تخص عميلها، فتخرج المهمة منها. undo أماكنها السابقة */
export async function moveTasks(input: string[], clientId: string): Promise<{ error?: string; undo: Places }> {
  const { sb } = await requireUser();
  const ids = pickedIds.safeParse(input);
  const to = z.string().uuid().safeParse(clientId);
  if (!ids.success) return { error: TOO_MANY, undo: [] };
  if (!to.success) return { error: "اختر العميل", undo: [] };
  const reads = await Promise.all(parts(ids.data).map((p) => sb.from("tasks").select("id, client_id, package_id").in("id", p).neq("client_id", to.data)));
  if (reads.some((r) => r.error)) return { error: "تعذّر الاتصال بقاعدة البيانات. لم تُنقل أي مهمة.", undo: [] };
  const old = reads.flatMap((r) => r.data as Places);
  if (!old.length) return { error: "المهام المحددة عند هذا العميل بالفعل.", undo: [] };
  const undo: Places = [];
  for (const p of parts(old)) {
    const { error } = await sb.from("tasks").update({ client_id: to.data, package_id: null }).in("id", p.map((t) => t.id));
    if (error) {
      const back = undo.length ? await putBack(sb, undo) : true;
      revalidatePath("/", "layout");
      return { error: !back ? "تعذّر إكمال النقل، ونُقل بعض المهام. حدّث الصفحة وانقل الباقي." : /client_not_found/.test(error.message) ? "العميل غير موجود أو حُذف. لم تُنقل أي مهمة." : "تعذّر النقل. لم تُنقل أي مهمة؛ حاول مرة أخرى.", undo: [] };
    }
    undo.push(...p);
  }
  revalidatePath("/", "layout");
  return { undo };
}

/** يعيد كل مهمة إلى عميلها وباقتها؛ طلب واحد لكل عميل وباقة */
async function putBack(sb: Awaited<ReturnType<typeof requireUser>>["sb"], places: Places): Promise<boolean> {
  const groups = Map.groupBy(places, (t) => `${t.client_id}|${t.package_id ?? ""}`);
  const res = await Promise.all([...groups.values()].flatMap((g) => parts(g).map((p) => sb.from("tasks").update({ client_id: g[0].client_id, package_id: g[0].package_id }).in("id", p.map((t) => t.id)))));
  return !res.some((r) => r.error);
}

export async function moveTasksBack(input: Places): Promise<string | null> {
  const { sb } = await requireUser();
  const places = placeSchema.safeParse(input);
  if (!places.success || !places.data.length) return "تعذّر التراجع.";
  const ok = await putBack(sb, places.data);
  revalidatePath("/", "layout");
  return ok ? null : "تعذّر التراجع عن بعض المهام. حدّث الصفحة وراجعها.";
}
