import { getData } from "@/lib/data";
import { dueItems, moneyScope, parseMoneyFilter, type DueItem } from "@/lib/filters";
import { METHOD_LABELS, STATUS_LABELS } from "@/lib/constants";
import { fmtDateFull, fmtMonth, monthOf } from "@/lib/format";
import { buildXlsx, tableSheet, xlsxResponse } from "@/lib/xlsx";
import type { Client, Payment } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const d = await getData();
  const f = parseMoneyFilter(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const { clients, ids, payments } = moneyScope(d, f);
  const name = (id: string) => d.clientMap.get(id)?.name ?? "";
  const taskTitle = new Map(d.tasks.map((t) => [t.id, t.title]));
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));

  const filterText = [
    f.client ? `العميل: ${name(f.client)}` : "كل العملاء",
    f.month === "all" ? "كل الفترات" : fmtMonth(f.month),
    `صُدِّر في ${fmtDateFull(d.today)}`,
  ].join(" • ");

  // الدفعات (حسب فلتر الشهر)
  const paySheet = tableSheet<Payment>(
    "الدفعات",
    ["الدفعات", filterText],
    [
      { header: "التاريخ", width: 13, kind: "date", value: (p) => p.paid_at },
      { header: "العميل", width: 22, value: (p) => name(p.client_id) },
      {
        header: "مقابل",
        width: 30,
        value: (p) => (p.task_id ? taskTitle.get(p.task_id) ?? "مهمة" : p.package_id ? `باقة: ${pkgName.get(p.package_id) ?? ""}` : "دفعة عامة"),
      },
      { header: "المبلغ", width: 14, kind: "money", sum: true, value: (p) => p.amount },
      { header: "الطريقة", width: 14, value: (p) => METHOD_LABELS[p.method] },
      { header: "ملاحظة", width: 30, kind: "note", value: (p) => p.note },
    ],
    [...payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at)),
  );

  // المستحقات دلوقتي (مش مرتبطة بالشهر) — الباكدج بند واحد
  const dueSheet = tableSheet<DueItem>(
    "المستحقات",
    ["المستحقات حتى اليوم", filterText],
    [
      { header: "العميل", width: 22, value: (t) => name(t.client_id) },
      { header: "المهمة / الباقة", width: 30, value: (t) => t.title },
      { header: "الحالة", width: 11, value: (t) => STATUS_LABELS[t.status] },
      { header: "السعر", width: 13, kind: "money", sum: true, value: (t) => t.price },
      { header: "المدفوع", width: 13, kind: "money", sum: true, value: (t) => t.paid },
      { header: "المتبقي", width: 13, kind: "money", sum: true, value: (t) => t.remaining },
      { header: "موعد التسليم", width: 13, kind: "date", value: (t) => t.due },
    ],
    dueItems(d, ids),
  );

  // أرصدة العملاء
  const balSheet = tableSheet<Client>(
    "أرصدة العملاء",
    ["أرصدة العملاء حتى اليوم", filterText],
    [
      { header: "العميل", width: 22, value: (c) => c.name + (c.archived ? " (مؤرشف)" : "") },
      { header: "نوع التعامل", width: 12, value: (c) => (c.billing_type === "monthly" ? "شهري" : "بالقطعة") },
      { header: "الاشتراك الشهري", width: 14, kind: "money", value: (c) => (c.billing_type === "monthly" ? Number(c.monthly_fee) : null) },
      { header: "إجمالي قيمة العمل", width: 14, kind: "money", sum: true, value: (c) => d.ledgers.get(c.id)?.total ?? 0 },
      { header: "إجمالي المدفوع", width: 14, kind: "money", sum: true, value: (c) => d.ledgers.get(c.id)?.paid ?? 0 },
      { header: "المتبقي عليه", width: 14, kind: "money", sum: true, value: (c) => d.ledgers.get(c.id)?.remaining ?? 0 },
      { header: "رصيد مقدّم", width: 14, kind: "money", sum: true, value: (c) => d.ledgers.get(c.id)?.advance ?? 0 },
    ],
    clients.filter((c) => {
      const l = d.ledgers.get(c.id);
      return !c.archived || (l && (l.total || l.paid));
    }),
  );

  // التحصيل شهرًا بشهر (كل الشهور، بغض النظر عن فلتر الشهر)
  const allPays = d.payments.filter((p) => ids.has(p.client_id));
  const byMonth = new Map<string, number>();
  for (const p of allPays) byMonth.set(monthOf(p.paid_at), (byMonth.get(monthOf(p.paid_at)) ?? 0) + p.amount);
  const months = [...byMonth.keys()].sort().reverse();
  const monthSheet = tableSheet<string>(
    "التحصيل الشهري",
    ["التحصيل شهرًا بشهر", f.client ? `العميل: ${name(f.client)}` : "كل العملاء"],
    [
      { header: "الشهر", width: 18, value: (m) => fmtMonth(m) },
      { header: "المحصّل", width: 16, kind: "money", sum: true, value: (m) => Math.round((byMonth.get(m) ?? 0) * 100) / 100 },
      { header: "عدد الدفعات", width: 12, kind: "num", sum: true, value: (m) => allPays.filter((p) => monthOf(p.paid_at) === m).length },
    ],
    months,
  );

  return xlsxResponse(buildXlsx([paySheet, dueSheet, balSheet, monthSheet]), `money-${d.today}.xlsx`, `الحسابات-${d.today}.xlsx`);
}
