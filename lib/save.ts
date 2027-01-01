import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { fieldErrors, formObject, type FieldErrors } from "./validation";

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

/** أخطاء محفّزات القاعدة بعبارات مفهومة */
const DB_ERRORS: Record<string, string> = {
  client_not_found: "العميل غير موجود أو حُذف.",
  package_not_found: "الباقة غير موجودة أو حُذفت.",
  task_not_found: "المهمة غير موجودة أو حُذفت.",
  staff_not_found: "الموظف غير موجود أو حُذف.",
  member_not_found: "الموظف غير موجود أو حُذف.",
  request_not_found: "الطلب غير موجود أو حُذف.",
};

export function dbError(message: string): ActionState {
  const key = Object.keys(DB_ERRORS).find((k) => message.includes(k));
  return { ok: false, message: key ? DB_ERRORS[key] : "تعذّر الحفظ. تحقق من اتصالك وحاول مرة أخرى." };
}

export function refresh() {
  revalidatePath("/", "layout");
}

export const idOf = (fd: FormData) => {
  const v = fd.get("id");
  return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};

export async function save<S extends z.ZodTypeAny>(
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
