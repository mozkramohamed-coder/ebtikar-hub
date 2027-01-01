"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { notifyLater } from "@/lib/notify";
import { myTask, requireEmployee } from "@/lib/employee";
import { count } from "@/lib/plural";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { storedFiles, taskFolder } from "@/lib/team";
import { BUCKET, cleanName, fileExt, fileProblem, MAX_DELIVERIES, MAX_FILES, MAX_TASK_BYTES, MAX_TASK_FILES, normUrl } from "@/lib/work";

// كل إجراء هنا يتحقق أولًا أن المهمة مسندة للموظف الحالي، ولا يثق بأي قيمة يرسلها المتصفح.
const GONE = "لم تعد هذه المهمة مسندة إليك. حدّث الصفحة.";
const DONE = "اعتُمدت هذه المهمة بالفعل، ولا تستقبل تسليمًا جديدًا.";
const FAIL = "تعذّر الإرسال الآن. ما كتبته وملفاتك ما زالت هنا؛ حاول مرة أخرى.";

export async function startTask(taskId: string): Promise<string | null> {
  const t = await myTask(taskId);
  if (!t) return GONE;
  const { error } = await supabaseAdmin().from("tasks").update({ status: "doing" }).eq("id", t.id).eq("status", "todo");
  revalidatePath("/my", "layout");
  return error ? "تعذّر تحديث الحالة. حاول مرة أخرى." : null;
}

const Files = z.array(z.object({ name: z.string().min(1).max(500), size: z.number().int().nonnegative() })).min(1).max(MAX_FILES);

/** يصدر رابط رفع مؤقتًا لكل ملف؛ الملف يذهب من المتصفح إلى التخزين مباشرة */
export async function prepareUpload(taskId: string, files: { name: string; size: number }[]): Promise<{ error: string } | { slots: { path: string; url: string }[] }> {
  const me = await requireEmployee();
  const t = await myTask(taskId);
  if (!t) return { error: GONE };
  if (t.status === "done") return { error: DONE };
  const p = Files.safeParse(files);
  if (!p.success) return { error: `أرفق ${count(MAX_FILES, "file")} على الأكثر في المرة الواحدة.` };
  const bad = p.data.map(fileProblem).find(Boolean);
  if (bad) return { error: bad };
  try {
    const folder = taskFolder(me.ownerId, t.id);
    const have = await storedFiles(folder);
    const total = [...have.values(), ...p.data.map((f) => f.size)].reduce((a, b) => a + b, 0);
    if (have.size + p.data.length > MAX_TASK_FILES || total > MAX_TASK_BYTES) return { error: "امتلأت المساحة المخصصة لهذه المهمة. ارفع الملفات على Google Drive وضع رابطها في خانة الرابط." };
    const box = supabaseAdmin().storage.from(BUCKET);
    const slots = await Promise.all(
      p.data.map(async (f) => {
        const ext = fileExt(f.name);
        const path = `${folder}/${crypto.randomUUID()}${ext ? `.${ext}` : ""}`;
        const { data, error } = await box.createSignedUploadUrl(path);
        if (error) throw error;
        return { path, url: data.signedUrl };
      }),
    );
    return { slots };
  } catch (e) {
    console.error("[work] prepare", (e as Error).message);
    return { error: FAIL };
  }
}

const Submit = z.object({
  id: z.string().uuid(),
  note: z.string().trim().max(2000, "الملاحظة أطول من المسموح (٢٠٠٠ حرف)."),
  url: z.string().trim().max(2000, "الرابط طويل جدًا."),
  files: z.array(z.object({ path: z.string().max(300), name: z.string().min(1).max(500) })).max(MAX_FILES),
});

export async function submitWork(taskId: string, input: z.input<typeof Submit>): Promise<{ error?: string }> {
  const me = await requireEmployee();
  const t = await myTask(taskId);
  if (!t) return { error: GONE };
  const p = Submit.safeParse(input);
  if (!p.success) return { error: p.error.issues[0]?.message ?? FAIL };
  const { id, note } = p.data;
  if (t.deliveries.some((d) => d.id === id)) return {}; // إعادة إرسال بعد انقطاع الشبكة: وصل من قبل
  if (t.status === "done") return { error: DONE };
  if (t.deliveries.length >= MAX_DELIVERIES) return { error: "وصلت هذه المهمة إلى الحد الأقصى من التسليمات." };
  const url = p.data.url ? normUrl(p.data.url) : null;
  if (p.data.url && !url) return { error: "الرابط غير صحيح. مثال: https://drive.google.com/…" };
  if (!url && !p.data.files.length && !note) return { error: "أرفق ملفًا أو رابطًا، أو اكتب ما أنجزته." };
  try {
    // لا نقبل إلا ملفات وصلت فعلًا إلى مخزن هذه المهمة، وبحجمها الحقيقي لا المُعلن
    const have = p.data.files.length ? await storedFiles(taskFolder(me.ownerId, t.id)) : new Map<string, number>();
    if (p.data.files.some((f) => !have.has(f.path))) return { error: "لم يكتمل رفع أحد الملفات. حاول مرة أخرى." };
    const files = p.data.files.map((f) => ({ path: f.path, name: cleanName(f.name), size: have.get(f.path)! }));

    const db = supabaseAdmin();
    const { data: row, error } = await db
      .from("task_deliveries")
      .upsert({ id, task_id: t.id, owner_id: me.ownerId, member_id: me.id, note: note || null, url, files }, { onConflict: "id", ignoreDuplicates: true })
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!row) return {};
    const up = await db.from("tasks").update({ status: "review" }).eq("id", t.id).in("status", ["todo", "doing"]);
    if (up.error) console.error("[work] status", up.error.message);

    const what = [files.length ? count(files.length, "file") : "", url ? "رابط" : ""].filter(Boolean).join(" و") || "ملاحظة";
    notifyLater({
      userId: me.ownerId,
      kind: "delivery",
      title: `وصل تسليم: ${t.title}`,
      body: `أرسل ${me.name}: ${what}. المهمة الآن قيد المراجعة.`,
      url: `/tasks?work=${t.id}`,
      dedupeKey: `delivery:${id}`,
      email: {
        subject: `وصل تسليم: ${t.title}`,
        lines: [
          { label: "المهمة", value: t.title },
          { label: "الموظف", value: me.name },
          { label: "المرفقات", value: what },
        ],
        cta: "مراجعة التسليم",
      },
    });
    revalidatePath("/my", "layout");
    return {};
  } catch (e) {
    console.error("[work] submit", (e as Error).message);
    return { error: FAIL };
  }
}
