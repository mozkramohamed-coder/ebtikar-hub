"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/data";
import { parseBackup } from "@/lib/backup";
import { cairoToIso } from "@/lib/format";
import type { ActionState } from "./actions";

const cairoIso = (local: string) => {
  const [date, time] = local.split(" ");
  return cairoToIso(date, time);
};
const noon = (d: string | null) => (d ? `${d}T10:00:00.000Z` : new Date().toISOString());

/**
 * يستورد ملف النسخة الاحتياطية (xlsx). آمن للتكرار: لا يكرر عميلًا بنفس الاسم،
 * ولا مهمة بنفس العميل والعنوان والتاريخ، ولا دفعة بنفس العميل والتاريخ والمبلغ.
 */
export async function importBackup(_: ActionState, fd: FormData): Promise<ActionState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { errors: { file: "اختر ملف النسخة الاحتياطية (xlsx)" } };
  if (file.size > 5 * 1024 * 1024) return { errors: { file: "حجم الملف أكبر من ٥ ميجابايت" } };
  if (!/\.xlsx$/i.test(file.name)) return { errors: { file: "الملف يجب أن يكون بصيغة xlsx" } };

  let data;
  try {
    data = await parseBackup(await file.arrayBuffer());
  } catch {
    return { errors: { file: "تعذّرت قراءة الملف. تأكد أنه ملف إكسل سليم." } };
  }
  const total = data.clients.length + data.tasks.length + data.payments.length + data.packages.length + data.expenses.length + data.appointments.length;
  if (!total) return { errors: { file: "لم نجد بيانات بالصيغة المتوقعة. استخدم ملف النسخة الاحتياطية المصدَّر من التطبيق (الجديد أو القديم)." } };

  const { sb } = await requireUser();
  const counts = { clients: 0, tasks: 0, payments: 0, packages: 0, expenses: 0, appointments: 0 };

  // العملاء (كل الأسماء المذكورة في أي ورقة)
  const { data: existing } = await sb.from("clients").select("id, name");
  const byName = new Map((existing ?? []).map((c) => [c.name.trim(), c.id]));
  const names = new Map(data.clients.map((c) => [c.name, c]));
  for (const n of [...data.tasks, ...data.payments, ...data.packages].map((x) => x.client)) if (!names.has(n)) names.set(n, { name: n, phone: null, field: null, monthly: false, notes: null });
  const newClients = [...names.values()].filter((c) => !byName.has(c.name));
  if (newClients.length) {
    const { data: ins, error } = await sb
      .from("clients")
      .insert(newClients.map((c) => ({ name: c.name, phone: c.phone, field: c.field, billing_type: c.monthly ? "monthly" : "piece", notes: c.notes })))
      .select("id, name");
    if (error) return { message: "تعذّر استيراد العملاء. لم يُضف شيء." };
    for (const c of ins ?? []) byName.set(c.name, c.id);
    counts.clients = ins?.length ?? 0;
  }
  const cid = (n: string) => byName.get(n.trim()) ?? null;

  // الباقات
  const { data: oldPk } = await sb.from("packages").select("client_id, name");
  const pkSeen = new Set((oldPk ?? []).map((k) => `${k.client_id}|${k.name}`));
  const pk = data.packages.filter((k) => cid(k.client) && !pkSeen.has(`${cid(k.client)}|${k.name}`));
  if (pk.length) {
    const { error } = await sb.from("packages").insert(pk.map((k) => ({ client_id: cid(k.client), name: k.name, price: k.price, created_at: noon(k.date) })));
    if (!error) counts.packages = pk.length;
  }

  // المهام
  const { data: oldT } = await sb.from("tasks").select("client_id, title, created_at");
  const tSeen = new Set((oldT ?? []).map((t) => `${t.client_id}|${t.title}|${t.created_at.slice(0, 10)}`));
  const tk = data.tasks.filter((t) => cid(t.client) && !tSeen.has(`${cid(t.client)}|${t.title}|${(t.date ?? "").slice(0, 10)}`));
  for (let i = 0; i < tk.length; i += 500) {
    const chunk = tk.slice(i, i + 500);
    const { error } = await sb.from("tasks").insert(
      chunk.map((t) => ({
        client_id: cid(t.client),
        title: t.title,
        type: t.type,
        status: t.status,
        hours: t.hours,
        price: t.price,
        created_at: noon(t.date),
        completed_at: t.status === "done" ? noon(t.date) : null,
      })),
    );
    if (!error) counts.tasks += chunk.length;
  }

  // الدفعات
  const { data: oldP } = await sb.from("payments").select("client_id, paid_at, amount");
  const pSeen = new Set((oldP ?? []).map((p) => `${p.client_id}|${p.paid_at}|${Number(p.amount)}`));
  const pays = data.payments.filter((p) => cid(p.client) && !pSeen.has(`${cid(p.client)}|${p.date}|${p.amount}`));
  if (pays.length) {
    const { error } = await sb.from("payments").insert(pays.map((p) => ({ client_id: cid(p.client), amount: p.amount, method: p.method, paid_at: p.date, note: p.note })));
    if (!error) counts.payments = pays.length;
  }

  // المصروفات
  const { data: oldE } = await sb.from("expenses").select("title, spent_at, amount");
  const eSeen = new Set((oldE ?? []).map((e) => `${e.title}|${e.spent_at}|${Number(e.amount)}`));
  const ex = data.expenses.filter((e) => !eSeen.has(`${e.title}|${e.date}|${e.amount}`));
  if (ex.length) {
    const { error } = await sb.from("expenses").insert(ex.map((e) => ({ title: e.title, category: e.category, monthly: e.monthly, amount: e.amount, spent_at: e.date })));
    if (!error) counts.expenses = ex.length;
  }

  // المواعيد
  const { data: oldA } = await sb.from("appointments").select("title, starts_at");
  const aSeen = new Set((oldA ?? []).map((a) => `${a.title}|${new Date(a.starts_at).toISOString()}`));
  const ap = data.appointments.map((a) => ({ ...a, iso: cairoIso(a.at) })).filter((a) => !aSeen.has(`${a.title}|${a.iso}`));
  if (ap.length) {
    const { error } = await sb.from("appointments").insert(ap.map((a) => ({ title: a.title, starts_at: a.iso, client_id: a.client ? cid(a.client) : null })));
    if (!error) counts.appointments = ap.length;
  }

  revalidatePath("/", "layout");
  const f = (n: number) => new Intl.NumberFormat("ar-EG").format(n);
  const added = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    ok: true,
    stamp: Date.now(),
    message: added
      ? `تم الاستيراد: ${f(counts.clients)} عميل، ${f(counts.tasks)} مهمة، ${f(counts.payments)} دفعة، ${f(counts.packages)} باقة، ${f(counts.expenses)} مصروف، ${f(counts.appointments)} موعد.${data.warnings.length ? ` ملاحظات: ${data.warnings.slice(0, 3).join(" ")}` : ""}`
      : "كل بيانات الملف موجودة بالفعل؛ لم يُضف شيء جديد.",
  };
}
