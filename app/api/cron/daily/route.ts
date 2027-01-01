import { supabaseAdmin } from "@/lib/supabase/admin";
import { cronAuthorized, unauthorized } from "@/lib/cron-auth";
import { notify } from "@/lib/notify";
import { clientLedger } from "@/lib/balance";
import { tableMissing } from "@/lib/team";
import { payroll, type PayrollRow } from "@/lib/accounts";
import { addDays, addMonths, cairoToIso, fmtMonth, fmtTime, money, monthEnd, monthOf, round2, todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { fetchAll } from "@/lib/fetch-all";
import { dueSubscriptions, isPayDay } from "@/lib/recurring";
import type { Client, Package, Payment, Payslip, Staff, StaffEntry, Task } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const cairoHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const group = <T extends { owner_id: string }>(rows: T[] | null) => {
  const m = new Map<string, T[]>();
  for (const r of rows ?? []) m.set(r.owner_id, [...(m.get(r.owner_id) ?? []), r]);
  return m;
};

/**
 * الملخص اليومي لكل مستخدم: المهام المتأخرة والمستحقة اليوم، مواعيد اليوم، والمستحقات،
 * ومواعيد دفع العملاء، والفواتير التي عليك، والمرتبات التي حان صرفها.
 * - يُستدعى كل ساعة (Supabase pg_cron) فيصل لكل مستخدم في ساعته المختارة،
 *   أو مرة يوميًا (Vercel Cron) مع ?all=1 فيصل للجميع.
 * - مفتاح منع التكرار يضمن ملخصًا واحدًا في اليوم مهما تكرر الاستدعاء.
 * - كل البيانات تُجلب بعدد ثابت من الاستعلامات لكل المستخدمين معًا (لا N+1).
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return unauthorized();
  const db = supabaseAdmin();
  const today = todayCairo();
  const hour = cairoHour();
  const all = new URL(req.url).searchParams.get("all") === "1";

  const { data: profiles, error } = await db.from("profiles").select("id, display_name, notify_email, notify_push, daily_digest_hour");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const due = (profiles ?? []).filter((p) => all || (p.daily_digest_hour ?? 9) <= hour);
  if (!due.length) return Response.json({ ok: true, users: 0 });
  const ids = due.map((p) => p.id);

  const dayStart = cairoToIso(today, "00:00");
  const dayEnd = cairoToIso(addDays(today, 1), "00:00");
  type Row = Record<string, unknown> & { id: string; owner_id: string };
  type Appt = { id: string; owner_id: string; title: string; starts_at: string };
  type Cl = { id: string; owner_id: string; name: string; billing_type: string; archived: boolean };
  type Bill = { id: string; owner_id: string; title: string; amount: number; spent_at: string };
  type PayDay = { id: string; owner_id: string; pay_day: number; monthly_fee: number | null };
  const [tasks, appts, clients, payments, packages, payDays, bills, salaries] = await Promise.all([
    fetchAll<Row>((a, b) => db.from("tasks").select("owner_id, id, client_id, package_id, title, status, price, due_date, created_at").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Appt>((a, b) => db.from("appointments").select("owner_id, id, title, starts_at").in("owner_id", ids).gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at").order("id").range(a, b)),
    fetchAll<Cl>((a, b) => db.from("clients").select("owner_id, id, name, billing_type, archived").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Row>((a, b) => db.from("payments").select("owner_id, id, client_id, task_id, package_id, amount, created_at").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Row>((a, b) => db.from("packages").select("owner_id, id, client_id, price, status, created_at").in("owner_id", ids).order("id").range(a, b)),
    // العمود من 005_clients_strategy.sql؛ قبل تشغيله لا توجد أيام دفع
    fetchAll<PayDay>((a, b) => db.from("clients").select("owner_id, id, pay_day, monthly_fee").in("owner_id", ids).eq("archived", false).not("pay_day", "is", null).order("id").range(a, b)).catch(() => [] as PayDay[]),
    // فواتير عليك موعدها اليوم أو غدًا (006_accounting.sql)
    fetchAll<Bill>((a, b) => db.from("expenses").select("owner_id, id, title, amount, spent_at").in("owner_id", ids).eq("paid", false).gte("spent_at", today).lte("spent_at", addDays(today, 1)).order("spent_at").order("id").range(a, b)).catch(() => [] as Bill[]),
    unpaidSalaries(db, ids, today),
  ]);
  const T = group(tasks), A = group(appts), C = group(clients), P = group(payments), K = group(packages);
  const D = group(payDays.filter((c) => isPayDay(c.pay_day, today)));
  const B = group(bills);
  const firstOfMonth = today.endsWith("-01");
  let sent = 0;

  await Promise.all(
    due.map(async (p) => {
      const ts = (T.get(p.id) ?? []).map((t) => ({ ...t, price: Number(t.price) })) as unknown as Task[];
      const open = ts.filter((t) => t.status !== "done" && t.due_date);
      const overdue = open.filter((t) => t.due_date! < today);
      const dueToday = open.filter((t) => t.due_date === today);
      const ap = A.get(p.id) ?? [];
      const cl = (C.get(p.id) ?? []).filter((c) => !c.archived);
      const pays = (P.get(p.id) ?? []).map((x) => ({ ...x, amount: Number(x.amount) })) as unknown as Payment[];
      const pkgs = (K.get(p.id) ?? []).map((x) => ({ ...x, price: Number(x.price) })) as unknown as Package[];
      let owed = 0;
      const remains = new Map<string, number>();
      for (const c of cl) {
        const r = clientLedger(
          ts.filter((t) => t.client_id === c.id),
          pays.filter((x) => x.client_id === c.id),
          pkgs.filter((x) => x.client_id === c.id),
        ).remaining;
        remains.set(c.id, r);
        owed += r;
      }

      const parts = [
        overdue.length && count(overdue.length, "overdue"),
        dueToday.length && `${count(dueToday.length, "task")} لليوم`,
        ap.length && `${count(ap.length, "appointment")} اليوم`,
      ].filter(Boolean) as string[];
      if (parts.length) {
        const name = (id: string) => cl.find((c) => c.id === id)?.name ?? "";
        const r = await notify({
          userId: p.id,
          kind: "digest",
          title: overdue.length ? "لديك مهام متأخرة" : "ملخص يومك",
          body: parts.join("، ") + (owed > 0 ? ` • مستحقات ${money(owed)}` : ""),
          url: overdue.length || dueToday.length ? "/tasks?status=open" : "/calendar",
          dedupeKey: `digest:${today}`,
          email: {
            subject: `ملخص يومك في ابتكار: ${parts.join("، ")}`,
            intro: `صباح الخير${p.display_name ? ` يا ${p.display_name}` : ""}، هذا ما ينتظرك اليوم:`,
            items: [
              ...overdue.slice(0, 8).map((t) => `متأخرة: ${t.title} — ${name(t.client_id)}`),
              ...dueToday.slice(0, 8).map((t) => `اليوم: ${t.title} — ${name(t.client_id)}`),
              ...ap.slice(0, 5).map((a) => `موعد ${fmtTime(a.starts_at)}: ${a.title}`),
            ],
            lines: owed > 0 ? [{ label: "إجمالي المستحقات على العملاء", value: money(owed) }] : undefined,
            cta: "افتح المهام",
          },
        });
        if (r.created) sent++;
      }

      // يوم الدفع: من عليه مبلغ، أو من لم يُسجَّل اشتراك هذا الشهر له بعد
      const payers = (D.get(p.id) ?? []).flatMap((x) => {
        const c = cl.find((y) => y.id === x.id);
        if (!c) return [];
        const sub = dueSubscriptions([{ ...c, monthly_fee: Number(x.monthly_fee) } as unknown as Client], pkgs, today).length ? Number(x.monthly_fee) : 0;
        const amount = (remains.get(x.id) ?? 0) + sub;
        return amount > 0 ? [{ id: x.id, name: c.name, amount }] : [];
      });
      if (payers.length) {
        const one = payers.length === 1;
        const title = one ? `موعد دفع ${payers[0].name} اليوم` : `موعد الدفع اليوم: ${count(payers.length, "client")}`;
        const r = await notify({
          userId: p.id,
          kind: "payday",
          title,
          body: one ? `المطلوب ${money(payers[0].amount)}` : payers.slice(0, 5).map((x) => `${x.name}: ${money(x.amount)}`).join("، "),
          url: one ? `/clients/${payers[0].id}` : "/clients?show=owes",
          dedupeKey: `payday:${today}`,
          email: { subject: title, intro: "حان موعد الدفع المتفق عليه:", lines: payers.slice(0, 20).map((x) => ({ label: x.name, value: money(x.amount) })), cta: one ? "افتح ملف العميل" : "افتح العملاء" },
        });
        if (r.created) sent++;
      }

      for (const [day, word] of [[today, "اليوم"], [addDays(today, 1), "غدًا"]] as const) {
        const due = (B.get(p.id) ?? []).filter((x) => x.spent_at === day);
        if (!due.length) continue;
        const title = due.length === 1 ? `موعد دفع «${due[0].title}» ${word}` : `عليك ${word} ${count(due.length, "bill")}`;
        const r = await notify({
          userId: p.id,
          kind: "bill",
          title,
          body: due.length === 1 ? `المطلوب ${money(Number(due[0].amount))}` : due.slice(0, 5).map((x) => `${x.title}: ${money(Number(x.amount))}`).join("، "),
          url: "/money/expenses#bills",
          dedupeKey: `bills:${today}:${day}`,
          email: { subject: title, intro: "فواتير عليك لم تُسجَّل مدفوعة بعد:", lines: due.slice(0, 20).map((x) => ({ label: x.title, value: money(Number(x.amount)) })), cta: "افتح الفواتير" },
        });
        if (r.created) sent++;
      }

      const pay = salaries.get(p.id);
      if (pay) {
        const title = `مرتبات ${fmtMonth(pay.month)} لم تُصرف بعد`;
        const r = await notify({
          userId: p.id,
          kind: "payroll",
          title,
          body: `${count(pay.rows.length, "salary")} بإجمالي ${money(pay.total)}`,
          url: pay.month === today.slice(0, 7) ? "/money/salaries" : `/money/salaries?month=${pay.month}`,
          dedupeKey: `payroll:${today}`,
          email: { subject: title, intro: "حان موعد صرف المرتبات. اصرفها بضغطة واحدة من صفحة المرتبات:", lines: [...pay.rows.slice(0, 20).map((x) => ({ label: x.staff.name, value: money(x.net) })), { label: "الإجمالي", value: money(pay.total) }], cta: "افتح المرتبات" },
        });
        if (r.created) sent++;
      }

      if (firstOfMonth) {
        const monthly = cl.filter((c) => c.billing_type === "monthly");
        if (monthly.length)
          await notify({
            userId: p.id,
            kind: "monthly",
            title: "بداية شهر جديد: اشتراكات العملاء الشهريين",
            body: `${count(monthly.length, "client")} باشتراك شهري: ${monthly.slice(0, 4).map((c) => c.name).join("، ")}${monthly.length > 4 ? "…" : ""}`,
            url: "/packages",
            dedupeKey: `monthly:${today.slice(0, 7)}`,
            email: {
              subject: "تذكير: اشتراكات العملاء الشهريين",
              intro: "بدأ شهر جديد. لا تنسَ تسجيل اشتراكات العملاء الشهريين وتحصيلها:",
              items: monthly.map((c) => c.name),
              cta: "سجّل الاشتراكات",
            },
          });
      }
    }),
  );
  const staff = await staffDigest(db, ids, today);
  return Response.json({ ok: true, users: due.length, sent: sent + staff });
}

/**
 * المرتبات التي حان صرفها: مرتبات الشهر في آخر يوم منه، وما بقي من الشهر الماضي يوم ٥.
 * في بقية الأيام لا استعلام. قبل تشغيل 006_accounting.sql لا شيء.
 */
async function unpaidSalaries(db: ReturnType<typeof supabaseAdmin>, ids: string[], today: string): Promise<Map<string, { month: string; rows: PayrollRow[]; total: number }>> {
  const ym = monthOf(today);
  const month = today === monthEnd(ym) ? ym : today.endsWith("-05") ? addMonths(ym, -1) : null;
  const out = new Map<string, { month: string; rows: PayrollRow[]; total: number }>();
  if (!month) return out;
  type O<T> = T & { owner_id: string };
  try {
    const [staff, slips, entries] = await Promise.all([
      fetchAll<O<Staff>>((a, b) => db.from("staff").select("owner_id, id, member_id, name, title, salary, started_on, active, show_slip").in("owner_id", ids).order("name").order("id").range(a, b)),
      fetchAll<O<Payslip>>((a, b) => db.from("payslips").select("owner_id, id, staff_id, month, base, bonus, deduction, advance, method, paid_at, note, created_at").in("owner_id", ids).order("id").range(a, b)),
      fetchAll<O<StaffEntry>>((a, b) => db.from("staff_entries").select("owner_id, id, staff_id, request_id, kind, amount, month, on_date, method, note, created_at").in("owner_id", ids).order("id").range(a, b)),
    ]);
    const S = group(staff.map((s) => ({ ...s, salary: Number(s.salary) })));
    const L = group(slips.map((p) => ({ ...p, base: Number(p.base), bonus: Number(p.bonus), deduction: Number(p.deduction), advance: Number(p.advance) })));
    const E = group(entries.map((e) => ({ ...e, amount: Number(e.amount) })));
    for (const [owner, list] of S) {
      const rows = payroll({ staff: list, payslips: L.get(owner) ?? [], entries: E.get(owner) ?? [] }, month).filter((r) => !r.slip);
      if (rows.length) out.set(owner, { month, rows, total: round2(rows.reduce((s, r) => s + r.net, 0)) });
    }
  } catch (e) {
    if (!/could not find the table|does not exist/i.test((e as Error).message)) console.error("[digest] salaries", (e as Error).message);
  }
  return out;
}

/** ملخص الموظفين: مهامهم المتأخرة والمستحقة اليوم. بلا أي مبالغ. */
async function staffDigest(db: ReturnType<typeof supabaseAdmin>, ids: string[], today: string): Promise<number> {
  const { data: members, error } = await db.from("members").select("id, name").in("id", ids).eq("active", true);
  if (error && !tableMissing(error)) console.error("[digest] members", error.message);
  if (!members?.length) return 0;
  type Row = { task_id: string; member_id: string; tasks: { title: string; due_date: string } };
  const rows = await fetchAll<Row>(
    (a, b) =>
      db
        .from("task_assignments")
        .select("task_id, member_id, tasks!inner(title, status, due_date)")
        .in("member_id", members.map((m) => m.id))
        .in("tasks.status", ["todo", "doing"])
        .lte("tasks.due_date", today)
        .order("task_id")
        .range(a, b) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>,
  );
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.member_id, [...(by.get(r.member_id) ?? []), r]);
  const res = await Promise.all(
    members.map(async (m) => {
      const mine = by.get(m.id) ?? [];
      if (!mine.length) return false;
      const late = mine.filter((r) => r.tasks.due_date < today);
      const now = mine.filter((r) => r.tasks.due_date === today);
      const parts = [late.length && count(late.length, "overdue"), now.length && `${count(now.length, "task")} لليوم`].filter(Boolean).join("، ");
      const r = await notify({
        userId: m.id,
        kind: "digest",
        title: late.length ? "لديك مهام متأخرة" : "مهام اليوم",
        body: parts,
        url: mine.length === 1 ? `/my/t/${mine[0].task_id}` : "/my",
        dedupeKey: `digest:team:${today}`, // غير مفتاح ملخص مساحته الخاصة إن كانت له مساحة
        email: {
          subject: `مهامك اليوم: ${parts}`,
          intro: `صباح الخير يا ${m.name}، هذا ما ينتظرك اليوم:`,
          items: [...late.slice(0, 8).map((t) => `متأخرة: ${t.tasks.title}`), ...now.slice(0, 8).map((t) => `اليوم: ${t.tasks.title}`)],
          cta: "افتح مهامي",
        },
      });
      return r.created;
    }),
  );
  return res.filter(Boolean).length;
}
