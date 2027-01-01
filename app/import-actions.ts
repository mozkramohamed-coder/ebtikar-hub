"use server";

import { revalidatePath } from "next/cache";
import { getData, requireUser } from "@/lib/data";
import { balancesReady } from "@/lib/accounts";
import { pairTasks, parseBackup, staffLabels, type ClientExtra } from "@/lib/backup";
import { cairoToIso, toCairoDate } from "@/lib/format";
import { count } from "@/lib/plural";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";

const cairoIso = (local: string) => {
  const [date, time] = local.split(" ");
  return cairoToIso(date, time);
};
const noon = (d: string | null) => (d ? `${d}T10:00:00.000Z` : new Date().toISOString());
/** ينفّذ على دفعات متوازية صغيرة ويرجّع عدد ما نجح */
async function inBatches<T>(rows: T[], run: (r: T) => PromiseLike<{ error: unknown }>): Promise<number> {
  let ok = 0;
  for (let i = 0; i < rows.length; i += 10) ok += (await Promise.all(rows.slice(i, i + 10).map(run))).filter((r) => !r.error).length;
  return ok;
}

/**
 * يستورد ملف النسخة الاحتياطية (xlsx). آمن للتكرار: لا يكرر عميلًا بنفس الاسم،
 * ولا مهمة بنفس العميل والعنوان والتاريخ، ولا دفعة بنفس العميل والتاريخ والمبلغ.
 * ولا مرتبًا لموظف عن شهر صُرف فيه. ويكمل الخانات الفارغة في بيانات العميل الموجود ولا يستبدل شيئًا كتبته.
 * ومع خيار update تأخذ المهام الموجودة حالتها وسعرها من الملف.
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
  const total = data.clients.length + data.tasks.length + data.payments.length + data.packages.length + data.expenses.length + data.staff.length + data.moves.length + data.appointments.length;
  if (!total) return { errors: { file: "لم نجد بيانات بالصيغة المتوقعة. استخدم ملف النسخة الاحتياطية المصدَّر من التطبيق (الجديد أو القديم)." } };

  const update = fd.get("update") === "1";
  const [{ sb, user }, d] = await Promise.all([requireUser(), getData()]);
  const counts = { clients: 0, tasks: 0, payments: 0, packages: 0, expenses: 0, staff: 0, payslips: 0, entries: 0, moves: 0, appointments: 0 };
  let changed = 0;

  // العملاء (كل الأسماء المذكورة في أي ورقة)
  const byName = new Map(d.clients.map((c) => [c.name.trim(), c.id]));
  const names = new Map(data.clients.map((c) => [c.name, c]));
  for (const n of [...data.tasks, ...data.payments, ...data.packages].map((x) => x.client)) if (!names.has(n)) names.set(n, { name: n, phone: null, field: null, monthly: false, notes: null, extra: {} });
  const extra = (x: ClientExtra) => (d.hub ? { kind: x.kind ?? null, pay_day: x.pay_day ?? null, contact_name: x.contact_name ?? null, email: x.email ?? null, website: x.website ?? null, address: x.address ?? null, about: x.about ?? null } : {});
  const newClients = [...names.values()].filter((c) => !byName.has(c.name));
  if (newClients.length) {
    const { data: ins, error } = await sb
      .from("clients")
      .insert(newClients.map((c) => ({ name: c.name, phone: c.phone, field: c.field, billing_type: c.monthly ? "monthly" : "piece", notes: c.notes, ...extra(c.extra) })))
      .select("id, name");
    if (error) return { message: "تعذّر استيراد العملاء. لم يُضف شيء." };
    for (const c of ins ?? []) byName.set(c.name, c.id);
    counts.clients = ins?.length ?? 0;
  }
  const cid = (n: string) => byName.get(n.trim()) ?? null;

  // العميل الموجود: نكمل الفارغ فقط
  const fills = data.clients.flatMap((c) => {
    const old = d.clientMap.get(cid(c.name) ?? "");
    if (!old) return [];
    const now = { phone: c.phone, field: c.field, notes: c.notes, ...extra(c.extra) };
    const patch = Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== null && !old[k as keyof typeof old]));
    return Object.keys(patch).length ? [{ id: old.id, patch }] : [];
  });
  const filled = await inBatches(fills, (x) => sb.from("clients").update(x.patch).eq("id", x.id));

  // الباقات
  const pkSeen = new Set(d.packages.map((k) => `${k.client_id}|${k.name}`));
  const pk = data.packages.filter((k) => cid(k.client) && !pkSeen.has(`${cid(k.client)}|${k.name}`));
  const pkgs: { id: string; client_id: string; name: string }[] = [...d.packages];
  if (pk.length) {
    const { data: ins, error } = await sb.from("packages").insert(pk.map((k) => ({ client_id: cid(k.client), name: k.name, price: k.price, created_at: noon(k.date) }))).select("id, client_id, name");
    if (!error) counts.packages = pk.length;
    pkgs.push(...(ins ?? []));
  }

  // المهام. مهمة الباقة تُكتب في الملف «العنوان (اسم الباقة)»، فنطابقها بالصيغتين ونعيد ربطها بباقتها
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));
  const fileKey = (t: (typeof data.tasks)[number]) => `${cid(t.client)}|${t.title}|${t.date ?? ""}`;
  const keys = (t: (typeof d.tasks)[number]) => {
    const titles = t.package_id ? [t.title, `${t.title} (${pkgName.get(t.package_id) ?? "باقة"})`] : [t.title];
    return titles.flatMap((x) => [`${t.client_id}|${x}|${toCairoDate(t.created_at)}`, `${t.client_id}|${x}|`]);
  };
  const tSeen = new Set(d.tasks.flatMap(keys));
  const inPackage = (t: (typeof data.tasks)[number]) => pkgs.find((k) => k.client_id === cid(t.client) && t.title.endsWith(` (${k.name})`) && t.title.length > k.name.length + 3);
  if (update) {
    const stale = pairTasks(data.tasks, d.tasks, fileKey, keys).flatMap(([t, old]) => {
      const patch: Record<string, unknown> = {};
      if (old.status !== t.status) Object.assign(patch, { status: t.status, completed_at: t.status === "done" ? new Date().toISOString() : null });
      if (!old.package_id && Number(old.price) !== t.price) patch.price = t.price;
      if (t.hours && Number(old.hours) !== t.hours) patch.hours = t.hours;
      return Object.keys(patch).length ? [{ id: old.id, patch }] : [];
    });
    changed = await inBatches(stale, (x) => sb.from("tasks").update(x.patch).eq("id", x.id));
  }
  const tk = data.tasks.filter((t) => cid(t.client) && !tSeen.has(fileKey(t)));
  for (let i = 0; i < tk.length; i += 500) {
    const chunk = tk.slice(i, i + 500);
    const { error } = await sb.from("tasks").insert(
      chunk.map((t) => ({
        client_id: cid(t.client),
        package_id: inPackage(t)?.id ?? null,
        title: inPackage(t) ? t.title.slice(0, -(inPackage(t)!.name.length + 3)) : t.title,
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
  const pSeen = new Set(d.payments.map((p) => `${p.client_id}|${p.paid_at}|${Number(p.amount)}`));
  const pays = data.payments.filter((p) => cid(p.client) && !pSeen.has(`${cid(p.client)}|${p.date}|${p.amount}`));
  if (pays.length) {
    const { error } = await sb.from("payments").insert(pays.map((p) => ({ client_id: cid(p.client), amount: p.amount, method: p.method, paid_at: p.date, note: p.note })));
    if (!error) counts.payments = pays.length;
  }

  // المصروفات
  const eSeen = new Set([...d.expenses, ...d.bills].map((e) => `${e.title}|${e.spent_at}|${Number(e.amount)}`));
  // قبل تشغيل 006_accounting.sql لا مكان للفاتورة غير المدفوعة، وإدخالها كمصروف يفسد الحساب
  const ex = data.expenses.filter((e) => !eSeen.has(`${e.title}|${e.date}|${e.amount}`) && (d.acc || e.paid));
  if (ex.length) {
    const { error } = await sb.from("expenses").insert(ex.map((e) => ({ title: e.title, category: e.category, monthly: e.monthly, amount: e.amount, spent_at: e.date, ...(d.acc && { method: e.method, paid: e.paid }) })));
    if (!error) counts.expenses = ex.length;
  }

  // المرتبات والسلف والخزنة
  if (d.acc) {
    const staffId = new Map([...staffLabels(d.staff)].map(([id, label]) => [label, id]));
    const member = new Map((d.team ?? []).filter((m) => !d.staff.some((s) => s.member_id === m.id)).map((m) => [m.name.trim(), m.id]));
    const people = [...new Map(data.staff.map((s) => [s.name, s])).values()].filter((s) => !staffId.has(s.name));
    if (people.length) {
      const { data: ins, error } = await sb
        .from("staff")
        .insert(people.map((s) => ({ name: s.name, title: s.title, salary: s.salary, active: s.active, member_id: member.get(s.name) ?? null, started_on: s.started_on ?? d.today })))
        .select("id, name");
      if (!error) counts.staff = people.length;
      for (const s of ins ?? []) staffId.set(s.name, s.id);
    }
    const sid = (n: string) => staffId.get(n);
    // السلف قبل الرواتب: إن تعذّرت السلف لا تُسجَّل رواتب خُصمت منها سلف غير موجودة
    const enSeen = new Set(d.entries.map((e) => `${e.staff_id}|${e.kind}|${e.on_date}|${e.month}|${e.amount}`));
    const en = data.entries.filter((e) => sid(e.staff) && !enSeen.has(`${sid(e.staff)}|${e.kind}|${e.on_date}|${e.month}|${e.amount}`));
    const entered = !en.length || !(await sb.from("staff_entries").insert(en.map(({ staff, ...e }) => ({ ...e, staff_id: sid(staff) })))).error;
    if (entered) {
      counts.entries = en.length;
      const slSeen = new Set(d.payslips.map((p) => `${p.staff_id}|${p.month}`));
      const sl = [...new Map(data.payslips.map((p) => [`${sid(p.staff)}|${p.month}`, p])).entries()].filter(([k, p]) => sid(p.staff) && !slSeen.has(k)).map(([, p]) => p);
      if (sl.length && !(await sb.from("payslips").insert(sl.map(({ staff, ...p }) => ({ ...p, staff_id: sid(staff) })))).error) counts.payslips = sl.length;
    }
    // تصحيح الأرصدة فرق محسوب على حركات الملف، فلا يُضاف فوق أرصدة ضُبطت هنا
    const ready = balancesReady(d.moves);
    const mvSeen = new Set(d.moves.map((m) => `${m.kind}|${m.moved_at}|${m.amount}|${m.method}|${m.to_method ?? ""}`));
    const mv = data.moves.filter((m) => !(ready && m.kind === "adjust") && !mvSeen.has(`${m.kind}|${m.date}|${m.amount}|${m.method}|${m.to_method ?? ""}`));
    if (mv.length && !(await sb.from("cash_moves").insert(mv.map(({ date, ...m }) => ({ ...m, moved_at: date })))).error) counts.moves = mv.length;
  }

  // المواعيد
  const aSeen = new Set(d.appointments.map((a) => `${a.title}|${new Date(a.starts_at).toISOString()}`));
  const ap = data.appointments.map((a) => ({ ...a, iso: cairoIso(a.at) })).filter((a) => !aSeen.has(`${a.title}|${a.iso}`));
  if (ap.length) {
    const { error } = await sb.from("appointments").insert(ap.map((a) => ({ title: a.title, starts_at: a.iso, client_id: a.client ? cid(a.client) : null })));
    if (!error) counts.appointments = ap.length;
  }

  // الاستراتيجيات: لمن ليست له استراتيجية مكتوبة
  let strategies = 0;
  if (d.hub && data.strategies.size) {
    const { data: have } = await sb.from("client_strategies").select("client_id, sections").limit(5000);
    const written = new Set((have ?? []).filter((x) => (x.sections as unknown[]).length).map((x) => x.client_id));
    const rows = [...data.strategies].flatMap(([name, sections]) => {
      const id = cid(name);
      return id && !written.has(id) ? [{ client_id: id, owner_id: user.id, sections }] : [];
    });
    if (rows.length && !(await supabaseAdmin().from("client_strategies").upsert(rows, { onConflict: "client_id" })).error) strategies = rows.length;
  }

  revalidatePath("/", "layout");
  const added = Object.values(counts).reduce((a, b) => a + b, 0) + strategies;
  const nouns = { clients: "client", tasks: "task", payments: "payment", packages: "package", expenses: "expense", payslips: "salary", entries: "entry", moves: "move", appointments: "appointment" } as const;
  const parts = [
    added && `أُضيف: ${[...(Object.keys(nouns) as (keyof typeof nouns)[]).filter((k) => counts[k]).map((k) => count(counts[k], nouns[k])), counts.staff && `مرتبات ${count(counts.staff, "member")}`, strategies && `استراتيجيات ${count(strategies, "client")}`].filter(Boolean).join("، ")}.`,
    changed && `حُدّثت من الملف: ${count(changed, "task")}.`,
    filled && `اكتملت بيانات ${count(filled, "client")}.`,
    data.warnings.length && `ملاحظات: ${data.warnings.slice(0, 3).join(" ")}`,
  ].filter(Boolean);
  return { ok: true, stamp: Date.now(), message: added || changed || filled ? parts.join(" ") : "كل بيانات الملف موجودة بالفعل؛ لم يُضف شيء جديد." };
}
