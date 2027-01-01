"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dropLogo, storeLogo } from "@/lib/client-files";
import { requireUser } from "@/lib/data";
import { requireEmployee } from "@/lib/employee";
import { notifyLater } from "@/lib/notify";
import { count } from "@/lib/plural";
import { hasStrategy, MAX_SECTION_BODY, MAX_SECTION_TITLE, MAX_SECTIONS, MAX_STRATEGY_FILES, SHARE_COLS, strategyKey, type ShareSettings, type StrategySection } from "@/lib/strategy";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isEmployee, storedFiles, taskFolder } from "@/lib/team";
import { BUCKET, cleanName, fileExt, fileProblem, MAX_FILES, MAX_TASK_BYTES, type DeliveryFile } from "@/lib/work";

// الكتابة هنا بصلاحية الخادم، لذلك يبدأ كل إجراء بالتحقق من أن العميل ملك المستخدم الحالي.
const uuid = z.string().uuid();
const GONE = "العميل غير موجود أو حُذف.";
const FAIL = "تعذّر الحفظ. حاول مرة أخرى.";

async function ownClient(id: string) {
  const { sb, user } = await requireUser();
  if (isEmployee(user)) throw new Error("forbidden");
  const { data } = await sb.from("clients").select("id, name, logo_path").eq("id", uuid.parse(id)).maybeSingle();
  return { sb, user, client: data as { id: string; name: string; logo_path: string | null } | null };
}

// ---------- الشعار ----------
/** رفع شعار لعميل موجود (من «شعارات العملاء»، عدة عملاء في مرة واحدة) */
export async function setLogo(clientId: string, fd: FormData): Promise<string | null> {
  const { sb, user, client } = await ownClient(clientId);
  if (!client) return GONE;
  const file = fd.get("logo");
  if (!(file instanceof File) || !file.size) return "اختر صورة الشعار.";
  const r = await storeLogo(user.id, file);
  if ("error" in r) return r.error;
  const { error } = await sb.from("clients").update({ logo_path: r.path }).eq("id", client.id);
  dropLogo(user.id, error ? r.path : client.logo_path);
  revalidatePath("/", "layout");
  return error ? FAIL : null;
}

// ---------- الاستراتيجية ----------
const Sections = z
  .array(z.object({ title: z.string().trim().max(MAX_SECTION_TITLE), body: z.string().max(MAX_SECTION_BODY) }))
  .max(MAX_SECTIONS);

export async function saveStrategy(clientId: string, sections: StrategySection[]): Promise<string | null> {
  const { user, client } = await ownClient(clientId);
  if (!client) return GONE;
  const p = Sections.safeParse(sections);
  if (!p.success) return "أحد الأقسام أطول من المسموح (٦٠٠٠ حرف للقسم).";
  const rows = p.data.map((s) => ({ title: s.title, body: s.body.replace(/\r\n/g, "\n").trim() })).filter((s) => s.body);
  if (rows.some((s) => !s.title)) return "اكتب عنوانًا لكل قسم.";
  const { error } = await supabaseAdmin().from("client_strategies").upsert({ client_id: client.id, owner_id: user.id, sections: rows, updated_at: new Date().toISOString() }, { onConflict: "client_id" });
  revalidatePath("/", "layout");
  return error ? FAIL : null;
}

const filesOf = async (clientId: string) => ((await supabaseAdmin().from("client_strategies").select("files").eq("client_id", clientId).maybeSingle()).data?.files ?? []) as DeliveryFile[];

const Meta = z.array(z.object({ name: z.string().min(1).max(500), size: z.number().int().nonnegative() })).min(1).max(MAX_FILES);

export async function prepareStrategyUpload(clientId: string, files: { name: string; size: number }[]): Promise<{ error: string } | { slots: { path: string; url: string }[] }> {
  const { user, client } = await ownClient(clientId);
  if (!client) return { error: GONE };
  const p = Meta.safeParse(files);
  if (!p.success) return { error: `ارفع ${count(MAX_FILES, "file")} على الأكثر في المرة الواحدة.` };
  const bad = p.data.map(fileProblem).find(Boolean);
  if (bad) return { error: bad };
  try {
    const folder = taskFolder(user.id, strategyKey(client.id));
    const have = await storedFiles(folder);
    const total = [...have.values(), ...p.data.map((f) => f.size)].reduce((a, b) => a + b, 0);
    if (have.size + p.data.length > MAX_STRATEGY_FILES || total > MAX_TASK_BYTES) return { error: "امتلأت مساحة ملفات هذا العميل. احذف ملفًا قديمًا، أو ضع رابط Google Drive داخل أحد الأقسام." };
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
    console.error("[strategy] prepare", (e as Error).message);
    return { error: "تعذّر بدء الرفع. حاول مرة أخرى." };
  }
}

export async function addStrategyFiles(clientId: string, files: { path: string; name: string }[]): Promise<string | null> {
  const { user, client } = await ownClient(clientId);
  if (!client) return GONE;
  const p = z.array(z.object({ path: z.string().max(300), name: z.string().min(1).max(500) })).min(1).max(MAX_FILES).safeParse(files);
  if (!p.success) return FAIL;
  try {
    const [have, old] = await Promise.all([storedFiles(taskFolder(user.id, strategyKey(client.id))), filesOf(client.id)]);
    if (p.data.some((f) => !have.has(f.path))) return "لم يكتمل رفع أحد الملفات. حاول مرة أخرى.";
    const fresh = p.data.filter((f) => !old.some((o) => o.path === f.path)).map((f) => ({ path: f.path, name: cleanName(f.name), size: have.get(f.path)! }));
    const { error } = await supabaseAdmin().from("client_strategies").upsert({ client_id: client.id, owner_id: user.id, files: [...old, ...fresh], updated_at: new Date().toISOString() }, { onConflict: "client_id" });
    if (error) throw error;
    revalidatePath("/", "layout");
    return null;
  } catch (e) {
    console.error("[strategy] add", (e as Error).message);
    return FAIL;
  }
}

export async function removeStrategyFile(clientId: string, path: string): Promise<string | null> {
  const { user, client } = await ownClient(clientId);
  if (!client) return GONE;
  const old = await filesOf(client.id);
  if (!old.some((f) => f.path === path)) return null;
  const db = supabaseAdmin();
  const { error } = await db.from("client_strategies").update({ files: old.filter((f) => f.path !== path), updated_at: new Date().toISOString() }).eq("client_id", client.id);
  if (!error && path.startsWith(`${taskFolder(user.id, strategyKey(client.id))}/`)) await db.storage.from(BUCKET).remove([path]);
  revalidatePath("/", "layout");
  return error ? "تعذّر حذف الملف. حاول مرة أخرى." : null;
}

/** رابط تنزيل قصير العمر، لصاحب النشاط أو لموظف سُمح له برؤية الاستراتيجية */
export async function strategyFileUrl(clientId: string, path: string): Promise<{ error: string } | { url: string }> {
  const id = uuid.parse(clientId);
  const { user } = await requireUser();
  const db = supabaseAdmin();
  if (isEmployee(user)) {
    const me = await requireEmployee();
    const { data } = await db.from("strategy_viewers").select("client_id").eq("client_id", id).eq("member_id", me.id).eq("owner_id", me.ownerId).maybeSingle();
    if (!data) return { error: "لم تعد هذه الاستراتيجية متاحة لك." };
  } else if (!(await ownClient(id)).client) return { error: GONE };
  const f = (await filesOf(id)).find((x) => x.path === path);
  if (!f) return { error: "الملف غير موجود." };
  const { data: s, error } = await db.storage.from(BUCKET).createSignedUrl(f.path, 120);
  return error ? { error: "تعذّر تنزيل الملف. حاول مرة أخرى." } : { url: `${s.signedUrl}&download=${encodeURIComponent(f.name)}` };
}

/** من يرى الاستراتيجية: صاحب النشاط وحده يقرر، موظفًا موظفًا */
export async function setViewer(clientId: string, memberId: string, on: boolean): Promise<string | null> {
  const { sb, user, client } = await ownClient(clientId);
  if (!client) return GONE;
  const { data: m } = await sb.from("members").select("id, name, active").eq("id", uuid.parse(memberId)).maybeSingle();
  if (!m) return "الموظف غير موجود أو حُذف.";
  const db = supabaseAdmin();
  if (!on) {
    const { error } = await db.from("strategy_viewers").delete().eq("client_id", client.id).eq("member_id", m.id);
    revalidatePath("/", "layout");
    return error ? FAIL : null;
  }
  const { data: row, error } = await db.from("strategy_viewers").upsert({ client_id: client.id, member_id: m.id, owner_id: user.id }, { onConflict: "client_id,member_id", ignoreDuplicates: true }).select("client_id").maybeSingle();
  if (error) return FAIL;
  const { data: st } = await db.from("client_strategies").select("sections, files").eq("client_id", client.id).maybeSingle();
  if (m.active && row && hasStrategy(st as { sections: StrategySection[]; files: DeliveryFile[] } | null))
    notifyLater({
      userId: m.id,
      kind: "strategy",
      title: `استراتيجية ${client.name} متاحة لك`,
      body: "اطّلع عليها قبل بدء العمل على مهام هذا العميل.",
      url: `/my/clients/${client.id}`,
      dedupeKey: `strategy:${client.id}`,
    });
  revalidatePath("/", "layout");
  return null;
}

// ---------- صفحة العميل ----------
const newToken = () => randomBytes(32).toString("base64url");
const Patch = z
  .object({
    active: z.boolean(),
    show_strategy: z.boolean(),
    show_tasks: z.boolean(),
    show_dues: z.boolean(),
    message: z
      .string()
      .max(2000)
      .transform((v) => v.replace(/\r\n/g, "\n").trim() || null),
  })
  .partial();

/** يغيّر إعدادات صفحة العميل، وينشئ رابطها في أول مرة */
export async function saveShare(clientId: string, patch: z.input<typeof Patch>): Promise<{ error: string } | { share: ShareSettings }> {
  const { user, client } = await ownClient(clientId);
  if (!client) return { error: GONE };
  const p = Patch.safeParse(patch);
  if (!p.success) return { error: "النص أطول من المسموح (٢٠٠٠ حرف)." };
  const db = supabaseAdmin();
  const ins = await db.from("client_shares").upsert({ client_id: client.id, owner_id: user.id, token: newToken() }, { onConflict: "client_id", ignoreDuplicates: true });
  if (ins.error) return { error: FAIL };
  const q = Object.keys(p.data).length ? db.from("client_shares").update(p.data).eq("client_id", client.id).select(SHARE_COLS).single() : db.from("client_shares").select(SHARE_COLS).eq("client_id", client.id).single();
  const { data, error } = await q;
  if (error) return { error: FAIL };
  revalidatePath("/", "layout");
  return { share: data as unknown as ShareSettings };
}

/** رابط جديد؛ القديم يتوقف فورًا */
export async function renewShare(clientId: string): Promise<{ error: string } | { share: ShareSettings }> {
  const { client } = await ownClient(clientId);
  if (!client) return { error: GONE };
  const { data, error } = await supabaseAdmin().from("client_shares").update({ token: newToken(), viewed_at: null }).eq("client_id", client.id).select(SHARE_COLS).single();
  if (error) return { error: FAIL };
  revalidatePath("/", "layout");
  return { share: data as unknown as ShareSettings };
}
