import { getData } from "@/lib/data";
import { filterTasks, parseTaskFilter } from "@/lib/filters";
import { STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDateFull, toCairoDate } from "@/lib/format";
import { buildXlsx, tableSheet, xlsxResponse } from "@/lib/xlsx";
import type { Task } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUS_FILTER: Record<string, string> = { open: "المفتوحة", todo: "لم يبدأ", doing: "قيد التنفيذ", review: "قيد المراجعة", done: "تم التسليم", all: "الكل" };
const PAY_FILTER: Record<string, string> = { all: "الكل", owes: "عليها مستحقات", paid: "مدفوعة" };

export async function GET(req: Request) {
  const d = await getData();
  const f = parseTaskFilter(Object.fromEntries(new URL(req.url).searchParams.entries()));
  const list = filterTasks(d, f);
  const led = (t: Task) => d.ledgers.get(t.client_id);
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));

  const filterText = [
    `الحالة: ${STATUS_FILTER[f.status] ?? f.status}`,
    f.type ? `النوع: ${typeLabel(f.type)}` : null,
    f.client ? `العميل: ${d.clientMap.get(f.client)?.name ?? ""}` : null,
    f.member ? `الموظف: ${d.team?.find((m) => m.id === f.member)?.name ?? ""}` : null,
    `الدفع: ${PAY_FILTER[f.pay] ?? f.pay}`,
    `صُدِّر في ${fmtDateFull(d.today)}`,
  ]
    .filter(Boolean)
    .join(" • ");

  const sheet = tableSheet<Task>(
    "المهام",
    ["المهام", filterText, "مهام الباقات سعرها ضمن سعر الباقة، لذلك تظهر هنا بصفر."],
    [
      { header: "العميل", width: 22, value: (t) => d.clientMap.get(t.client_id)?.name ?? "" },
      { header: "المهمة", width: 34, value: (t) => t.title },
      { header: "الباقة", width: 18, value: (t) => (t.package_id ? pkgName.get(t.package_id) ?? "باقة" : "") },
      { header: "النوع", width: 12, value: (t) => typeLabel(t.type) },
      { header: "الحالة", width: 11, value: (t) => STATUS_LABELS[t.status] },
      ...(d.team?.length ? [{ header: "الموظف", width: 16, value: (t: Task) => t.assignment?.name ?? "" }] : []),
      { header: "السعر", width: 13, kind: "money", sum: true, value: (t) => (t.package_id ? 0 : t.price) },
      { header: "المدفوع", width: 13, kind: "money", sum: true, value: (t) => (t.package_id ? 0 : led(t)?.taskPaid.get(t.id) ?? 0) },
      { header: "المتبقي", width: 13, kind: "money", sum: true, value: (t) => (t.package_id ? 0 : led(t)?.taskRemaining.get(t.id) ?? 0) },
      { header: "موعد التسليم", width: 13, kind: "date", value: (t) => t.due_date },
      { header: "تاريخ الإضافة", width: 13, kind: "date", value: (t) => toCairoDate(t.created_at) },
      { header: "تاريخ التسليم", width: 13, kind: "date", value: (t) => (t.completed_at ? toCairoDate(t.completed_at) : null) },
    ],
    list,
  );

  return xlsxResponse(buildXlsx([sheet]), `tasks-${d.today}.xlsx`, `المهام-${d.today}.xlsx`);
}
