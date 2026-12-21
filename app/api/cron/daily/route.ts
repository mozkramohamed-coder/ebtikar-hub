import { supabaseAdmin } from "@/lib/supabase/admin";
import { cronAuthorized, unauthorized } from "@/lib/cron-auth";
import { notify } from "@/lib/notify";
import { clientLedger } from "@/lib/balance";
import { addDays, cairoToIso, fmtTime, money, todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { fetchAll } from "@/lib/fetch-all";
import type { Package, Payment, Task } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const cairoHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const group = <T extends { owner_id: string }>(rows: T[] | null) => {
  const m = new Map<string, T[]>();
  for (const r of rows ?? []) m.set(r.owner_id, [...(m.get(r.owner_id) ?? []), r]);
  return m;
};

/**
 * الملخص اليومي لكل مستخدم: المهام المتأخرة والمستحقة اليوم، مواعيد اليوم، والمستحقات.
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
  const [tasks, appts, clients, payments, packages] = await Promise.all([
    fetchAll<Row>((a, b) => db.from("tasks").select("owner_id, id, client_id, package_id, title, status, price, due_date, created_at").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Appt>((a, b) => db.from("appointments").select("owner_id, id, title, starts_at").in("owner_id", ids).gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at").order("id").range(a, b)),
    fetchAll<Cl>((a, b) => db.from("clients").select("owner_id, id, name, billing_type, archived").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Row>((a, b) => db.from("payments").select("owner_id, id, client_id, task_id, package_id, amount, created_at").in("owner_id", ids).order("id").range(a, b)),
    fetchAll<Row>((a, b) => db.from("packages").select("owner_id, id, client_id, price, status, created_at").in("owner_id", ids).order("id").range(a, b)),
  ]);
  const T = group(tasks), A = group(appts), C = group(clients), P = group(payments), K = group(packages);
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
      for (const c of cl)
        owed += clientLedger(
          ts.filter((t) => t.client_id === c.id),
          pays.filter((x) => x.client_id === c.id),
          pkgs.filter((x) => x.client_id === c.id),
        ).remaining;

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
  return Response.json({ ok: true, users: due.length, sent });
}
