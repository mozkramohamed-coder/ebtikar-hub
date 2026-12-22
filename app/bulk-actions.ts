"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/data";
import { fetchAll } from "@/lib/fetch-all";
import { todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { MAX_BULK, norm } from "@/lib/quick-tasks";
import { readTaskSheet } from "@/lib/task-sheet";
import { fieldErrors, taskSchema } from "@/lib/validation";

/** يقرأ الملف ويرجّع جدوله للمراجعة. لا يحفظ شيئًا. */
export async function readTasksFile(fd: FormData): Promise<{ rows?: string[][]; error?: string }> {
  await requireUser();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "الملف فارغ. اختر ملفًا آخر." };
  if (file.size > 3 * 1024 * 1024) return { error: "حجم الملف أكبر من ٣ ميجابايت." };
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: "الملف يجب أن يكون بصيغة xlsx أو csv. إن كان بصيغة xls فاحفظه من إكسل بصيغة xlsx أولًا." };
  try {
    const rows = await readTaskSheet(file.name, await file.arrayBuffer(), todayCairo());
    return rows ? { rows } : { error: "لم نجد عمودًا باسم «المهمة». نزّل القالب واستخدم عناوين أعمدته." };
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
});
export type BulkItem = z.infer<typeof itemSchema>;
export interface BulkResult {
  error?: string;
  ids: string[];
  /** العملاء الذين أُنشئوا مع المهام، لزر «تراجع» */
  clientIds: string[];
}

const fail = (error: string): BulkResult => ({ error, ids: [], clientIds: [] });

/** يحفظ كل المهام معًا أو لا يحفظ شيئًا، وينشئ العملاء الجدد المذكورين فيها */
export async function addTasks(input: BulkItem[]): Promise<BulkResult> {
  const { sb } = await requireUser();
  const list = z.array(itemSchema).min(1).max(MAX_BULK).safeParse(input);
  if (!list.success) return fail(`تعذّر الحفظ. الحد الأقصى ${count(MAX_BULK, "task")} في المرة الواحدة.`);

  const { rows: found, error: readError } = await fetchAll<{ id: string; name: string }>((a, b) => sb.from("clients").select("id, name").order("id").range(a, b)).then(
    (rows) => ({ rows, error: false }),
    () => ({ rows: [], error: true }),
  );
  if (readError) return fail("تعذّر الاتصال بقاعدة البيانات. لم تُضف أي مهمة.");
  const byName = new Map(found.map((c) => [norm(c.name), c.id]));

  // العملاء الجدد: اسم واحد مهما تكرر
  const fresh = new Map<string, { id: string; name: string }>();
  const clientOf = (t: BulkItem) => {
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
  const rows = [];
  for (const [i, t] of list.data.entries()) {
    const p = taskSchema.safeParse({ ...t, client_id: clientOf(t) });
    if (!p.success) return fail(`«${t.title.slice(0, 40)}»: ${Object.values(fieldErrors(p.error))[0]}`);
    const d = p.data;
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
  revalidatePath("/", "layout");
  return { ids: rows.map((r) => r.id), clientIds: clients.map((c) => c.id) };
}

/** يحذف ما أُضيف للتو، ومعه العملاء الجدد إن لم يُسجَّل لهم شيء آخر */
export async function undoTasks(ids: string[], clientIds: string[]): Promise<string | null> {
  const { sb } = await requireUser();
  const uuids = z.array(z.string().uuid()).max(MAX_BULK);
  const { error } = await sb.from("tasks").delete().in("id", uuids.parse(ids));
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
