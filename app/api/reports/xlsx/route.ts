import { getData } from "@/lib/data";
import { buildReport, PACKAGE_TYPE, parseParams, type MonthRow, type StatementLine } from "@/lib/reports";
import { METHOD_LABELS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDateFull, fmtMonth } from "@/lib/format";
import { buildXlsx, tableSheet, xlsxResponse, type Cell, type Sheet } from "@/lib/xlsx";
import type { Expense, Payment } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const d = await getData();
  const r = buildReport(d, parseParams(Object.fromEntries(new URL(req.url).searchParams.entries())));
  const p = r.params;
  const showWork = p.view !== "money";
  const showMoney = p.view !== "work";
  const clientName = p.type === "client" ? r.clients[0]?.name ?? "عميل" : null;
  const periodText =
    r.range.from || r.range.to
      ? `${r.range.from ? fmtDateFull(r.range.from) : "البداية"} ← ${r.range.to ? fmtDateFull(r.range.to) : "اليوم"}`
      : "كل الفترات";
  const subtitle = `${r.range.label} • ${periodText} • صُدِّر في ${fmtDateFull(d.today)}`;
  const title = clientName ? `تقرير العميل: ${clientName}` : "التقرير الإجمالي";

  // ---------- الملخص ----------
  const kv = (label: string, value: number | string, money = true): Cell[] => [
    { v: label, style: "bold" },
    typeof value === "number" ? { v: value, style: money ? "money" : "num" } : value,
  ];
  const summary: Cell[][] = [[{ v: title, style: "title" }], [{ v: subtitle, style: "note" }], []];
  if (showWork) {
    summary.push([{ v: "العمل", style: "header" }, { v: "", style: "header" }]);
    summary.push(kv("عدد المهام الجديدة", r.work.newCount, false));
    summary.push(kv("قيمة المهام الجديدة", r.work.newValue));
    summary.push(kv("عدد المهام المسلّمة", r.work.deliveredCount, false));
    summary.push(kv("قيمة المسلّم", r.work.deliveredValue));
    summary.push(kv("المهام المفتوحة حاليًا", r.work.openCount, false));
    summary.push(kv("مُسلَّم ولم يُدفع بعد (حاليًا)", r.work.deliveredUnpaid));
    if (r.hourly.rate) summary.push(kv(`متوسط قيمة الساعة (من ${r.hourly.hours} ساعة مسجلة)`, r.hourly.rate));
    summary.push([]);
  }
  if (showMoney) {
    summary.push([{ v: "المالية", style: "header" }, { v: "", style: "header" }]);
    summary.push(kv("المحصّل في الفترة", r.money.collected));
    if (!clientName) {
      if (r.money.other) summary.push(kv("دخل آخر من غير العملاء", r.money.other));
      summary.push(kv("المصروفات في الفترة", r.money.expenses - r.money.salaries));
      if (r.money.salaries) summary.push(kv("المرتبات والسلف في الفترة", r.money.salaries));
      summary.push(kv("صافي الربح", r.money.net));
    }
    if (r.previous) summary.push(kv(`المحصّل للمقارنة (${r.previous.note})`, r.previous.collected));
    summary.push(kv("إجمالي قيمة العمل حتى نهاية الفترة", r.money.totalWork));
    summary.push(kv("إجمالي المدفوع حتى نهاية الفترة", r.money.totalPaid));
    summary.push(kv(r.money.balance < 0 ? "رصيد مقدّم" : "المتبقي", Math.abs(r.money.balance)));
    summary.push([]);
    summary.push([{ v: "متوسط الدخل الشهري", style: "header" }, { v: "", style: "header" }]);
    summary.push(kv("متوسط المحصّل في الشهر", r.average.collected));
    summary.push(kv("متوسط قيمة المسلَّم شهريًا", r.average.delivered));
    summary.push(kv("متوسط قيمة العمل الجديد شهريًا", r.average.newValue));
    summary.push(kv("متوسط عدد المهام المسلّمة شهريًا", r.average.tasksDelivered, false));
    if (r.average.bestMonth) summary.push(kv(`أعلى شهر تحصيل (${fmtMonth(r.average.bestMonth.month)})`, r.average.bestMonth.collected));
    summary.push([
      {
        v: r.average.onlyPartial
          ? "الفترة تشمل الشهر الحالي فقط ولم ينتهِ بعد، لذا المتوسط حتى اليوم."
          : r.average.months
            ? `محسوب على ${r.average.months} شهر (${fmtMonth(r.average.from!)} ← ${fmtMonth(r.average.to!)})، والأشهر التي لم يُحصَّل فيها شيء محسوبة بصفر.${
                r.average.excludedCurrent ? " الشهر الحالي غير محسوب لأنه لم ينتهِ بعد." : ""
              }`
            : "لا توجد بيانات",
        style: "note",
      },
    ]);
    if (r.aging.total > 0) {
      summary.push([]);
      summary.push([{ v: "أعمار المستحقات (حاليًا)", style: "header" }, { v: "", style: "header" }]);
      summary.push(kv("سُلّم منذ ٣٠ يومًا أو أقل", r.aging.d30));
      summary.push(kv("٣١ – ٦٠ يومًا", r.aging.d60));
      summary.push(kv("٦١ – ٩٠ يومًا", r.aging.d90));
      summary.push(kv("أكثر من ٩٠ يومًا", r.aging.older));
      summary.push(kv("لم يُسلَّم بعد", r.aging.open));
    }
    if (r.byMethod.length) {
      summary.push([]);
      summary.push([{ v: "المحصّل حسب طريقة الدفع", style: "header" }, { v: "", style: "header" }]);
      for (const x of r.byMethod) summary.push(kv(METHOD_LABELS[x.method], x.value));
    }
    if (r.byCategory.length) {
      summary.push([]);
      summary.push([{ v: "المصروفات حسب التصنيف", style: "header" }, { v: "", style: "header" }]);
      for (const x of r.byCategory) summary.push(kv(x.label, x.value));
    }
  }
  if (showWork && r.byType.length) {
    summary.push([]);
    summary.push([{ v: "المسلَّم حسب النوع", style: "header" }, { v: "", style: "header" }]);
    for (const x of r.byType) summary.push(kv(`${x.type === PACKAGE_TYPE ? "باقات" : typeLabel(x.type)} (${x.count})`, x.value));
  }
  const sheets: Sheet[] = [{ name: "الملخص", rows: summary, widths: [42, 20] }];

  // ---------- شهرًا بشهر ----------
  if (r.monthly.length) {
    sheets.push(
      tableSheet<MonthRow>(
        "شهرًا بشهر",
        ["شهرًا بشهر", subtitle],
        [
          { header: "الشهر", width: 18, value: (m) => m.fullLabel + (m.partial ? " (جارٍ)" : "") },
          { header: "مهام جديدة", width: 13, kind: "num", sum: true, value: (m) => m.newCount },
          { header: "قيمة الجديد", width: 15, kind: "money", sum: true, value: (m) => m.newValue },
          { header: "المسلَّم (عدد)", width: 13, kind: "num", sum: true, value: (m) => m.deliveredCount },
          { header: "قيمة المسلَّم", width: 16, kind: "money", sum: true, value: (m) => m.delivered },
          { header: "المحصّل", width: 15, kind: "money", sum: true, value: (m) => m.collected },
          ...(clientName
            ? []
            : ([
                { header: "دخل آخر", width: 15, kind: "money", sum: true, value: (m: MonthRow) => m.other },
                { header: "المصروفات والمرتبات", width: 19, kind: "money", sum: true, value: (m: MonthRow) => m.expenses },
                { header: "الصافي", width: 15, kind: "money", sum: true, value: (m: MonthRow) => m.net },
              ] as const)),
        ],
        r.monthly,
      ),
    );
  }

  // ---------- العملاء / كشف الحساب ----------
  if (p.type === "all") {
    sheets.push(
      tableSheet(
        "العملاء",
        ["العملاء", subtitle],
        [
          { header: "العميل", width: 24, value: (x: (typeof r.rows)[number]) => x.client.name },
          { header: "مهام جديدة", width: 13, kind: "num", sum: true, value: (x) => x.newCount },
          { header: "المسلَّم", width: 15, kind: "money", sum: true, value: (x) => x.delivered },
          { header: "المحصّل", width: 15, kind: "money", sum: true, value: (x) => x.collected },
          { header: "المتبقي (سالب = مقدّم)", width: 18, kind: "money", sum: true, value: (x) => x.balance },
        ],
        r.rows,
      ),
    );
  } else if (r.statement) {
    if (showWork) {
      sheets.push(
        tableSheet(
          "مهام العميل",
          [`مهام ${clientName}`, subtitle],
          [
            { header: "المهمة", width: 32, value: (x: (typeof r.clientTasks)[number]) => x.task.title },
            { header: "النوع", width: 11, value: (x) => typeLabel(x.task.type) },
            { header: "الحالة", width: 11, value: (x) => STATUS_LABELS[x.task.status] },
            { header: "السعر", width: 13, kind: "money", sum: true, value: (x) => (x.task.package_id ? 0 : x.task.price) },
            { header: "المدفوع", width: 13, kind: "money", sum: true, value: (x) => x.paid },
            { header: "المتبقي", width: 13, kind: "money", sum: true, value: (x) => x.remaining },
            { header: "موعد التسليم", width: 13, kind: "date", value: (x) => x.task.due_date },
          ],
          r.clientTasks,
        ),
      );
    }
    if (showWork && r.clientPackages.length) {
      sheets.push(
        tableSheet(
          "الباقات",
          [`باقات ${clientName}`, subtitle],
          [
            { header: "الباقة", width: 28, value: (x: (typeof r.clientPackages)[number]) => x.pkg.name },
            { header: "الحالة", width: 11, value: (x) => (x.pkg.status === "done" ? "منتهية" : "نشطة") },
            { header: "عدد المهام", width: 12, kind: "num", value: (x) => x.tasks.length },
            { header: "السعر", width: 13, kind: "money", sum: true, value: (x) => x.pkg.price },
            { header: "المدفوع", width: 13, kind: "money", sum: true, value: (x) => x.paid },
            { header: "المتبقي", width: 13, kind: "money", sum: true, value: (x) => x.remaining },
          ],
          r.clientPackages,
        ),
      );
    }
    if (showMoney) {
      const st = r.statement;
      const sheet = tableSheet<StatementLine>(
        "كشف حساب",
        [`كشف حساب ${clientName}`, `${subtitle} • رصيد أول الفترة: ${st.opening} • الرصيد الموجب = على العميل`],
        [
          { header: "التاريخ", width: 13, kind: "date", value: (l) => l.date },
          { header: "البيان", width: 34, value: (l) => l.desc },
          { header: "المستحق", width: 13, kind: "money", sum: true, value: (l) => l.debit || null },
          { header: "المدفوع", width: 13, kind: "money", sum: true, value: (l) => l.credit || null },
          { header: "الرصيد", width: 14, kind: "money", value: (l) => l.balance },
        ],
        st.lines,
      );
      sheet.rows.push([{ v: "رصيد آخر الفترة", style: "totalText" }, { v: "", style: "totalText" }, { v: "", style: "totalText" }, { v: "", style: "totalText" }, { v: st.closing, style: "totalMoney" }]);
      sheets.push(sheet);
    }
  }

  // ---------- الدفعات ----------
  if (showMoney) {
    sheets.push(
      tableSheet<Payment>(
        "الدفعات",
        ["الدفعات في الفترة", subtitle],
        [
          { header: "التاريخ", width: 13, kind: "date", value: (x) => x.paid_at },
          { header: "العميل", width: 22, value: (x) => d.clientMap.get(x.client_id)?.name ?? "" },
          { header: "المبلغ", width: 14, kind: "money", sum: true, value: (x) => x.amount },
          { header: "الطريقة", width: 14, value: (x) => METHOD_LABELS[x.method] },
          { header: "ملاحظة", width: 30, kind: "note", value: (x) => x.note },
        ],
        r.periodPayments,
      ),
    );
  }
  if (showMoney && r.periodExpenses.length) {
    sheets.push(
      tableSheet<Expense>(
        "المصروفات",
        ["المصروفات في الفترة", subtitle],
        [
          { header: "التاريخ", width: 13, kind: "date", value: (x) => x.spent_at },
          { header: "البند", width: 28, value: (x) => x.title },
          { header: "التصنيف", width: 20, value: (x) => x.category || "أخرى" },
          { header: "ثابت شهريًا", width: 12, value: (x) => (x.monthly ? "نعم" : "") },
          { header: "الطريقة", width: 14, value: (x) => (x.method ? METHOD_LABELS[x.method] : "") },
          { header: "المبلغ", width: 14, kind: "money", sum: true, value: (x) => x.amount },
        ],
        r.periodExpenses,
      ),
    );
  }

  return xlsxResponse(buildXlsx(sheets), `report-${d.today}.xlsx`, `${clientName ? `تقرير-${clientName}` : "التقرير"}-${d.today}.xlsx`);
}
