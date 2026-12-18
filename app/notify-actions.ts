"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/data";

export async function markRead(id: string) {
  const { sb } = await requireUser();
  await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", z.string().uuid().parse(id)).is("read_at", null);
  revalidatePath("/", "layout");
}

export async function markAllRead() {
  const { sb } = await requireUser();
  await sb.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/", "layout");
}

export async function savePrefs(prefs: { notify_email: boolean; notify_push: boolean; daily_digest_hour: number }) {
  const { sb, user } = await requireUser();
  const p = z.object({ notify_email: z.boolean(), notify_push: z.boolean(), daily_digest_hour: z.number().int().min(0).max(23) }).parse(prefs);
  const { error } = await sb.from("profiles").update(p).eq("id", user.id);
  return error ? "تعذّر حفظ الإعدادات." : null;
}
