import "server-only";
import { z } from "zod/v4";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getFreshData, type Data } from "./data";
import { buildReport } from "./reports";
import { METHOD_LABELS, STATUS_LABELS, typeLabel } from "./constants";
import { addDays, cairoToIso, monthOf, toCairoDate } from "./format";
import { normDigits, normPhone } from "./validation";
import { notifyLater } from "./notify";

/**
 * أدوات المساعد الذكي. كل أداة تعمل بجلسة المستخدم نفسه (RLS)،
 * فلا يمكنها رؤية أو تعديل بيانات أي مستخدم آخر.
 */
export interface ToolCtx {
  sb: SupabaseClient;
  userId: string;
  /** يُستدعى عند كل تعديل حتى تُحدَّث الصفحات بعد انتهاء الرد */
  changed: (what: string) => void;
}

const DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("تاريخ بصيغة YYYY-MM-DD");

const r2 = (n: number) => Math.round(n * 100) / 100;
const j = (v: unknown) => JSON.stringify(v);

/** يبحث عن عميل بالاسم (تطابق تام ثم جزئي). يرجع خطأ واضحًا عند الغموض. */
function findClient(d: Data, name: string) {
  const q = name.trim().toLowerCase();
  const all = d.clients.filter((c) => !c.archived);
  const exact = all.filter((c) => c.name.trim().toLowerCase() === q);
  if (exact.length === 1) return exact[0];
  const part = all.filter((c) => c.name.toLowerCase().includes(q) || q.includes(c.name.toLowerCase()));
  if (part.length === 1) return part[0];
  if (part.length > 1) throw new Error(`يوجد أكثر من عميل يطابق «${name}»: ${part.map((c) => c.name).join("، ")}. اسأل المستخدم أيهم يقصد.`);
  throw new Error(`لا يوجد عميل باسم «${name}». العملاء: ${all.slice(0, 30).map((c) => c.name).join("، ") || "لا يوجد"}. اسأل المستخدم أو أضف العميل أولًا إن طلب ذلك.`);
}

export function makeTools(ctx: ToolCtx) {
  let cache: Data | null = null;
  const data = async (fresh = false) => (cache && !fresh ? cache : (cache = await getFreshData()));
  const dirty = (what: string) => {
    cache = null;
    ctx.changed(what);
  };

  const overview = betaZodTool({
    name: "get_overview",
    description:
      "ملخص سريع للوضع الحالي: المحصّل هذا الشهر، إجمالي المستحقات على العملاء، المهام المفتوحة والمتأخرة والمستحقة اليوم، مواعيد اليوم، وأعلى العملاء مديونية. استخدمه أولًا عند الأسئلة العامة.",
    inputSchema: z.object({}),
    eager_input_streaming: true,
    run: async () => {
      const d = await data();
      const ym = monthOf(d.today);
      const open = d.tasks.filter((t) => t.status !== "done");
      const debtors = d.clients
        .map((c) => ({ name: c.name, remaining: d.ledgers.get(c.id)?.remaining ?? 0 }))
        .filter((x) => x.remaining > 0)
        .sort((a, b) => b.remaining - a.remaining);
      return j({
        today: d.today,
        collected_this_month: r2(d.payments.filter((p) => p.paid_at.startsWith(ym)).reduce((s, p) => s + p.amount, 0)),
        expenses_this_month: r2(d.expenses.filter((e) => e.spent_at.startsWith(ym)).reduce((s, e) => s + e.amount, 0)),
        monthly_goal: d.profile?.monthly_goal ?? null,
        total_owed: r2(debtors.reduce((s, x) => s + x.remaining, 0)),
        top_debtors: debtors.slice(0, 5),
        open_tasks: open.length,
        overdue: open.filter((t) => t.due_date && t.due_date < d.today).map((t) => ({ title: t.title, client: d.clientMap.get(t.client_id)?.name, due: t.due_date })),
        due_today: open.filter((t) => t.due_date === d.today).map((t) => ({ title: t.title, client: d.clientMap.get(t.client_id)?.name })),
        appointments_today: d.appointments.filter((a) => toCairoDate(a.starts_at) === d.today).map((a) => ({ title: a.title, at: a.starts_at })),
        clients_count: d.clients.filter((c) => !c.archived).length,
      });
    },
  });

  const listTasks = betaZodTool({
    name: "list_tasks",
    description: "عرض المهام مع فلاتر اختيارية. الحالات: todo (لم يبدأ)، doing (قيد التنفيذ)، review (قيد المراجعة)، done (تم التسليم)، open (كل غير المسلّم).",
    inputSchema: z.object({
      status: z.enum(["todo", "doing", "review", "done", "open", "all"]).optional(),
      client: z.string().optional().describe("اسم العميل"),
      overdue_only: z.boolean().optional(),
      due_within_days: z.number().int().min(0).max(60).optional().describe("المهام المستحقة خلال عدد أيام"),
      limit: z.number().int().min(1).max(50).optional(),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      let list = d.tasks;
      if (a.client) {
        const c = findClient(d, a.client);
        list = list.filter((t) => t.client_id === c.id);
      }
      const st = a.status ?? "open";
      if (st === "open") list = list.filter((t) => t.status !== "done");
      else if (st !== "all") list = list.filter((t) => t.status === st);
      if (a.overdue_only) list = list.filter((t) => t.status !== "done" && t.due_date && t.due_date < d.today);
      if (a.due_within_days !== undefined) {
        const end = addDays(d.today, a.due_within_days);
        list = list.filter((t) => t.due_date && t.due_date <= end && t.status !== "done");
      }
      const total = list.length;
      return j({
        total,
        tasks: list.slice(0, a.limit ?? 20).map((t) => {
          const l = d.ledgers.get(t.client_id);
          return {
            title: t.title,
            client: d.clientMap.get(t.client_id)?.name,
            status: STATUS_LABELS[t.status],
            type: typeLabel(t.type),
            price: t.package_id ? "ضمن باقة" : t.price,
            remaining: t.package_id ? undefined : l?.taskRemaining.get(t.id) ?? 0,
            due: t.due_date,
            created: toCairoDate(t.created_at),
          };
        }),
      });
    },
  });

  const listClients = betaZodTool({
    name: "list_clients",
    description: "قائمة العملاء مع إجمالي الشغل والمدفوع والمتبقي والرصيد المقدم لكل عميل.",
    inputSchema: z.object({ query: z.string().optional().describe("جزء من الاسم"), owes_only: z.boolean().optional() }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      let list = d.clients.filter((c) => !c.archived);
      if (a.query) list = list.filter((c) => c.name.toLowerCase().includes(a.query!.toLowerCase()));
      const rows = list.map((c) => {
        const l = d.ledgers.get(c.id);
        return { name: c.name, field: c.field, billing: c.billing_type === "monthly" ? "شهري" : "بالقطعة", total: l?.total ?? 0, paid: l?.paid ?? 0, remaining: l?.remaining ?? 0, advance: l?.advance ?? 0 };
      });
      return j(a.owes_only ? rows.filter((r) => r.remaining > 0) : rows);
    },
  });

  const report = betaZodTool({
    name: "financial_report",
    description:
      "تقرير مالي وتشغيلي لفترة: قيمة الشغل الجديد والمسلّم، المحصّل، الرصيد، التوزيع حسب النوع وطريقة الدفع، ومتوسط شهري. يمكن حصره في عميل واحد (ومعه كشف حساب).",
    inputSchema: z.object({
      period: z.enum(["this_month", "last_month", "this_year", "all", "custom"]),
      from: DATE.optional(),
      to: DATE.optional(),
      client: z.string().optional().describe("اسم العميل لتقرير عميل واحد"),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      const c = a.client ? findClient(d, a.client) : null;
      const r = buildReport(d, { type: c ? "client" : "all", client: c?.id, period: a.period, from: a.from, to: a.to, view: "both" });
      const exp = d.expenses.filter((e) => (!r.range.from || e.spent_at >= r.range.from) && (!r.range.to || e.spent_at <= r.range.to));
      return j({
        range: r.range,
        work: r.work,
        money: r.money,
        expenses: r2(exp.reduce((s, e) => s + e.amount, 0)),
        net: r2(r.money.collected - exp.reduce((s, e) => s + e.amount, 0)),
        by_type: r.byType,
        by_method: r.byMethod,
        monthly: r.monthly.slice(-6),
        clients: c ? undefined : r.rows.slice(0, 15),
        statement: c ? r.statement?.lines.slice(-25) : undefined,
      });
    },
  });

  const addTask = betaZodTool({
    name: "add_task",
    description: "إضافة مهمة جديدة لعميل موجود. لا تخترع سعرًا أو موعدًا لم يذكره المستخدم.",
    inputSchema: z.object({
      client: z.string().min(1).describe("اسم العميل كما يعرفه المستخدم"),
      title: z.string().min(1).max(160),
      type: z.enum(["design", "photo", "video", "web", "other"]).optional().describe("design تصميم، photo تصوير، video مونتاج، web مواقع، other أخرى"),
      price: z.number().min(0).max(10_000_000).optional(),
      due_date: DATE.optional(),
      status: z.enum(["todo", "doing", "review", "done"]).optional(),
      notes: z.string().max(2000).optional(),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      const c = findClient(d, a.client);
      const status = a.status ?? "todo";
      const { data: row, error } = await ctx.sb
        .from("tasks")
        .insert({
          client_id: c.id,
          title: a.title.trim(),
          type: a.type ?? "design",
          price: a.price ?? 0,
          due_date: a.due_date ?? null,
          status,
          notes: a.notes ?? null,
          completed_at: status === "done" ? new Date().toISOString() : null,
        })
        .select("id")
        .single();
      if (error) throw new Error("تعذّر حفظ المهمة.");
      dirty("task");
      notifyLater({
        userId: ctx.userId,
        kind: "task_added",
        title: "أضاف المساعد مهمة جديدة",
        body: `${a.title} — ${c.name}${a.due_date ? ` (التسليم ${a.due_date})` : ""}`,
        url: "/tasks",
        dedupeKey: `ai-task:${row.id}`,
        email: false,
      });
      return j({ ok: true, id: row.id, client: c.name, title: a.title, status: STATUS_LABELS[status] });
    },
  });

  const addPayment = betaZodTool({
    name: "add_payment",
    description: "تسجيل دفعة مستلمة من عميل. تُوزَّع تلقائيًا على أقدم المستحقات، والزيادة تصبح رصيدًا مقدمًا.",
    inputSchema: z.object({
      client: z.string().min(1),
      amount: z.number().positive().max(10_000_000),
      method: z.enum(["cash", "vodafone", "instapay", "bank"]).optional().describe("cash نقدًا، vodafone فودافون كاش، instapay إنستاباي، bank تحويل بنكي"),
      date: DATE.optional().describe("الافتراضي اليوم"),
      note: z.string().max(500).optional(),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      const c = findClient(d, a.client);
      const { error } = await ctx.sb.from("payments").insert({
        client_id: c.id,
        amount: r2(a.amount),
        method: a.method ?? "cash",
        paid_at: a.date ?? d.today,
        note: a.note ?? null,
      });
      if (error) throw new Error("تعذّر تسجيل الدفعة.");
      dirty("payment");
      const after = await data(true);
      return j({ ok: true, client: c.name, amount: a.amount, method: METHOD_LABELS[a.method ?? "cash"], remaining_now: after.ledgers.get(c.id)?.remaining ?? 0 });
    },
  });

  const addClient = betaZodTool({
    name: "add_client",
    description: "إضافة عميل جديد. استخدمه فقط إذا طلب المستخدم ذلك صراحة.",
    inputSchema: z.object({
      name: z.string().min(1).max(80),
      phone: z.string().max(30).optional(),
      field: z.string().max(80).optional(),
      monthly: z.boolean().optional().describe("عميل باشتراك شهري"),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      if (d.clients.some((c) => c.name.trim() === a.name.trim())) throw new Error(`العميل «${a.name}» موجود بالفعل.`);
      const phone = a.phone ? normPhone(normDigits(a.phone)) : "";
      if (phone === null) throw new Error("رقم الهاتف غير صحيح. مثال: 01012345678");
      const { error } = await ctx.sb.from("clients").insert({ name: a.name.trim(), phone: phone || null, field: a.field ?? null, billing_type: a.monthly ? "monthly" : "piece" });
      if (error) throw new Error("تعذّر إضافة العميل.");
      dirty("client");
      return j({ ok: true, name: a.name });
    },
  });

  const addAppointment = betaZodTool({
    name: "add_appointment",
    description: "إضافة موعد في التقويم (اجتماع، تصوير، تسليم…) بتوقيت القاهرة.",
    inputSchema: z.object({
      title: z.string().min(1).max(160),
      date: DATE,
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("HH:MM بنظام 24 ساعة"),
      client: z.string().optional(),
    }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      const c = a.client ? findClient(d, a.client) : null;
      const { error } = await ctx.sb.from("appointments").insert({ title: a.title.trim(), starts_at: cairoToIso(a.date, a.time), client_id: c?.id ?? null });
      if (error) throw new Error("تعذّر حفظ الموعد.");
      dirty("appointment");
      return j({ ok: true, title: a.title, date: a.date, time: a.time, client: c?.name });
    },
  });

  const setStatus = betaZodTool({
    name: "update_task_status",
    description: "تغيير حالة مهمة موجودة (مثل: تم التسليم). ابحث بالعنوان، ويُفضّل مع اسم العميل.",
    inputSchema: z.object({ title: z.string().min(1), client: z.string().optional(), status: z.enum(["todo", "doing", "review", "done"]) }),
    eager_input_streaming: true,
    run: async (a) => {
      const d = await data();
      const c = a.client ? findClient(d, a.client) : null;
      const q = a.title.trim().toLowerCase();
      const hits = d.tasks.filter((t) => (!c || t.client_id === c.id) && t.title.toLowerCase().includes(q));
      if (hits.length === 0) throw new Error(`لا توجد مهمة عنوانها يحتوي «${a.title}».`);
      if (hits.length > 1) throw new Error(`أكثر من مهمة تطابق: ${hits.slice(0, 8).map((t) => `${t.title} (${d.clientMap.get(t.client_id)?.name})`).join("، ")}. اسأل المستخدم أيها.`);
      const t = hits[0];
      const { error } = await ctx.sb
        .from("tasks")
        .update({ status: a.status, completed_at: a.status === "done" ? t.completed_at ?? new Date().toISOString() : null })
        .eq("id", t.id);
      if (error) throw new Error("تعذّر تحديث المهمة.");
      dirty("task");
      return j({ ok: true, title: t.title, status: STATUS_LABELS[a.status] });
    },
  });

  return [overview, listTasks, listClients, report, addTask, addPayment, addClient, addAppointment, setStatus];
}

/** وصف قصير لما يفعله المساعد الآن (يظهر للمستخدم أثناء التنفيذ) */
export const TOOL_LABELS: Record<string, string> = {
  get_overview: "يراجع الملخص",
  list_tasks: "يبحث في المهام",
  list_clients: "يراجع العملاء",
  financial_report: "يجهّز التقرير",
  add_task: "يضيف المهمة",
  add_payment: "يسجّل الدفعة",
  add_client: "يضيف العميل",
  add_appointment: "يضيف الموعد",
  update_task_status: "يحدّث المهمة",
};
