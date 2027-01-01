"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/data";
import { notifyLater } from "@/lib/notify";
import { safeNext } from "@/lib/safe-next";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { inviteOf, isLinked } from "@/lib/team";

const FAIL = "تعذّر الحفظ. تحقق من الاتصال وحاول مرة أخرى.";

/** صاحب الحساب وحده يقبل الدعوة أو يرفضها؛ الدعوة نفسها يكتبها الخادم فقط */
export async function answerInvite(accept: boolean): Promise<string | null> {
  const { user } = await requireUser();
  const invite = inviteOf(user);
  if (!invite) return "لم تعد هذه الدعوة قائمة.";
  const db = supabaseAdmin();
  const row = db.from("members");
  const { data: m, error } = await (accept ? row.update({ active: true }) : row.delete()).eq("id", user.id).eq("owner_id", invite.owner).select("name").maybeSingle();
  if (error) return FAIL;
  const join = accept && m;
  // إن فشل هذا بقيت الدعوة كما هي، فتصح المحاولة مرة أخرى
  const up = await db.auth.admin.updateUserById(user.id, { app_metadata: { invite: null, ...(join ? { role: "employee", owner_id: invite.owner, team: invite.team, linked: true, temp_password: null } : {}) } });
  if (up.error) return FAIL;
  if (m)
    notifyLater({
      userId: invite.owner,
      kind: "team",
      title: accept ? `انضمام جديد إلى فريقك: ${m.name}` : `لم تُقبل دعوتك: ${m.name}`,
      body: accept ? "الحساب جاهز لإسناد المهام." : undefined,
      url: "/team",
    });
  revalidatePath("/", "layout");
  if (accept && !m) return "أُلغيت هذه الدعوة من صاحبها.";
  redirect(accept ? "/my" : "/");
}

/** ينتقل بين مساحته الخاصة ومهامه في الفريق. لا يعمل إلا لمن انضم بحسابه الخاص */
export async function switchSpace(to: "team" | "own", next?: string): Promise<string | null> {
  const { user } = await requireUser();
  if (!isLinked(user)) redirect("/");
  const { error } = await supabaseAdmin().auth.admin.updateUserById(user.id, { app_metadata: { role: to === "team" ? "employee" : null } });
  if (error) return FAIL;
  revalidatePath("/", "layout");
  const path = safeNext(next, "/my");
  redirect(to === "own" ? "/" : /^\/my(\/|\?|$)/.test(path) ? path : "/my");
}
