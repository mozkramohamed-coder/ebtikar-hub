import { getData, type Data } from "@/lib/data";
import { bookMonths, journal, JOURNAL_LABELS, netOf, totals, type JournalRow, type Totals } from "@/lib/accounts";
import { dueItems, moneyScope, parseMoneyFilter, type DueItem } from "@/lib/filters";
import { ENTRY_LABELS, METHOD_LABELS, STATUS_LABELS, WALLET_LABELS } from "@/lib/constants";
import { fmtDateFull, fmtMonth, monthOf } from "@/lib/format";
import { buildXlsx, tableSheet, xlsxResponse, type Sheet } from "@/lib/xlsx";
import type { Client, Expense, Payment, Payslip, StaffEntry } from "@/lib/types";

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

  // أوراق العمل كله لا تُنسب لعميل بعينه
  const books = f.client ? [] : bookSheets(d, f.month, filterText);
  return xlsxResponse(buildXlsx([...books, paySheet, dueSheet, balSheet, monthSheet]), `money-${d.today}.xlsx`, `الحسابات-${d.today}.xlsx`);
}

/** قائمة الدخل وكل الحركات والمصروفات والمرتبات */
function bookSheets(d: Data, month: string, sub: string): Sheet[] {
  const on = (date: string) => month === "all" || monthOf(date) === month;
  const who = new Map(d.staff.map((s) => [s.id, s.name]));
  type M = Totals & { month: string };
  const income: M[] = (month === "all" ? bookMonths(d, d.today) : [month]).map((m) => ({ month: m, ...totals(d, (x) => monthOf(x) === m) }));
  const sheets = [
    tableSheet<M>(
      "الدخل والربح",
      ["الدخل والخرج وصافي الربح شهرًا بشهر", `${sub} • كل مبلغ محسوب في شهر دفعه`],
      [
        { header: "الشهر", width: 18, value: (x) => fmtMonth(x.month) },
        { header: "من العملاء", width: 14, kind: "money", sum: true, value: (x) => x.clients },
        { header: "دخل آخر", width: 13, kind: "money", sum: true, value: (x) => x.other },
        { header: "إجمالي الدخل", width: 15, kind: "money", sum: true, value: (x) => x.income },
        { header: "المصروفات", width: 14, kind: "money", sum: true, value: (x) => x.expenses },
        { header: "المرتبات والسلف", width: 16, kind: "money", sum: true, value: (x) => x.salaries },
        { header: "صافي الربح", width: 15, kind: "money", sum: true, value: (x) => x.profit },
        { header: "سحب لنفسك", width: 13, kind: "money", sum: true, value: (x) => x.draws },
        { header: "إضافة مال", width: 13, kind: "money", sum: true, value: (x) => x.deposits },
      ],
      income,
    ),
    tableSheet<JournalRow>(
      "كل الحركات",
      ["كل حركات المال", `${sub} • الموجب دخل والسالب خرج`],
      [
        { header: "التاريخ", width: 13, kind: "date", value: (r) => r.date },
        { header: "النوع", width: 18, value: (r) => JOURNAL_LABELS[r.kind] },
        { header: "البيان", width: 30, value: (r) => r.title },
        { header: "المبلغ", width: 14, kind: "money", value: (r) => r.amount },
        { header: "المكان", width: 24, value: (r) => (r.to ? `من ${WALLET_LABELS[r.method]} إلى ${WALLET_LABELS[r.to]}` : WALLET_LABELS[r.method]) },
        { header: "ملاحظة", width: 30, kind: "note", value: (r) => r.note },
      ],
      journal(d, (id) => d.clientMap.get(id)?.name ?? "").filter((r) => on(r.date)),
    ),
  ];
  const expenses = d.expenses.filter((e) => on(e.spent_at));
  if (expenses.length || d.bills.length)
    sheets.push(
      tableSheet<Expense>(
        "المصروفات",
        ["المصروفات، وأولها ما لم يُدفع بعد", sub],
        [
          { header: "التاريخ", width: 13, kind: "date", value: (e) => e.spent_at },
          { header: "البند", width: 28, value: (e) => e.title },
          { header: "التصنيف", width: 20, value: (e) => e.category || "أخرى" },
          { header: "المدفوع", width: 14, kind: "money", sum: true, value: (e) => (e.paid === false ? null : e.amount) },
          { header: "لم يُدفع بعد", width: 14, kind: "money", sum: true, value: (e) => (e.paid === false ? e.amount : null) },
          { header: "الطريقة", width: 14, value: (e) => (e.paid !== false && e.method ? METHOD_LABELS[e.method] : "") },
        ],
        [...d.bills, ...expenses],
      ),
    );
  const slips = d.payslips.filter((p) => on(p.paid_at));
  if (slips.length)
    sheets.push(
      tableSheet<Payslip>(
        "المرتبات",
        ["المرتبات المصروفة", sub],
        [
          { header: "الموظف", width: 24, value: (p) => who.get(p.staff_id) ?? "" },
          { header: "عن شهر", width: 16, value: (p) => fmtMonth(p.month) },
          { header: "الراتب", width: 13, kind: "money", sum: true, value: (p) => p.base },
          { header: "مكافآت", width: 13, kind: "money", sum: true, value: (p) => p.bonus },
          { header: "خصومات", width: 13, kind: "money", sum: true, value: (p) => p.deduction },
          { header: "من السلف", width: 13, kind: "money", sum: true, value: (p) => p.advance },
          { header: "ما استلمه", width: 14, kind: "money", sum: true, value: netOf },
          { header: "تاريخ الصرف", width: 13, kind: "date", value: (p) => p.paid_at },
          { header: "الطريقة", width: 14, value: (p) => METHOD_LABELS[p.method] },
        ],
        slips,
      ),
    );
  const entries = d.entries.filter((e) => on(e.on_date));
  if (entries.length)
    sheets.push(
      tableSheet<StaffEntry>(
        "السلف والمكافآت",
        ["السلف والمكافآت والخصومات", sub],
        [
          { header: "التاريخ", width: 13, kind: "date", value: (e) => e.on_date },
          { header: "الموظف", width: 24, value: (e) => who.get(e.staff_id) ?? "" },
          { header: "النوع", width: 10, value: (e) => ENTRY_LABELS[e.kind] },
          { header: "المبلغ", width: 13, kind: "money", value: (e) => e.amount },
          { header: "في مرتب", width: 16, value: (e) => (e.kind === "advance" ? "" : fmtMonth(e.month)) },
          { header: "ملاحظة", width: 30, kind: "note", value: (e) => e.note },
        ],
        entries,
      ),
    );
  return sheets;
}
