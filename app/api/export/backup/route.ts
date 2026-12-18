import { getData } from "@/lib/data";
import { METHOD_LABELS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDateFull, toCairoDate } from "@/lib/format";
import { SHEETS } from "@/lib/backup";
import { buildXlsx, tableSheet, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

/** نسخة احتياطية كاملة بنفس صيغة ملف الاستيراد، فيمكن رفعها مرة أخرى كما هي */
export async function GET() {
  const d = await getData();
  const name = (id: string | null) => (id ? d.clientMap.get(id)?.name ?? "" : "");
  const pkgName = new Map(d.packages.map((k) => [k.id, k.name]));
  const note = `نسخة احتياطية • ${fmtDateFull(d.today)}`;
  const time = (iso: string) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
    return `${toCairoDate(iso)} ${p}`;
  };
  const H = (k: keyof typeof SHEETS, i: number) => (SHEETS[k].headers as readonly string[])[i] ?? "";

  const sheets = [
    tableSheet(SHEETS.clients.name, [SHEETS.clients.name, note], [
      { header: H("clients", 0), width: 24, value: (c) => c.name },
      { header: H("clients", 1), width: 16, value: (c) => c.phone ?? "" },
      { header: H("clients", 2), width: 18, value: (c) => c.field ?? "" },
      { header: H("clients", 3), width: 8, value: (c) => (c.billing_type === "monthly" ? "شهري" : "") },
      { header: H("clients", 4), width: 40, kind: "note", value: (c) => c.notes ?? "" },
    ], d.clients),
    tableSheet(SHEETS.tasks.name, [SHEETS.tasks.name, note], [
      { header: H("tasks", 0), width: 13, kind: "date", value: (t) => toCairoDate(t.created_at) },
      { header: H("tasks", 1), width: 22, value: (t) => name(t.client_id) },
      { header: H("tasks", 2), width: 34, value: (t) => t.title + (t.package_id ? ` (${pkgName.get(t.package_id) ?? "باقة"})` : "") },
      { header: H("tasks", 3), width: 12, value: (t) => typeLabel(t.type) },
      { header: H("tasks", 4), width: 14, value: (t) => STATUS_LABELS[t.status] },
      { header: H("tasks", 5), width: 9, kind: "num", sum: true, value: (t) => t.hours },
      { header: H("tasks", 6), width: 13, kind: "money", sum: true, value: (t) => (t.package_id ? 0 : t.price) },
    ], d.tasks),
    tableSheet(SHEETS.payments.name, [SHEETS.payments.name, note], [
      { header: H("payments", 0), width: 13, kind: "date", value: (p) => p.paid_at },
      { header: H("payments", 1), width: 22, value: (p) => name(p.client_id) },
      { header: H("payments", 2), width: 14, value: (p) => METHOD_LABELS[p.method] },
      { header: H("payments", 3), width: 13, kind: "money", sum: true, value: (p) => p.amount },
      { header: H("payments", 4), width: 34, kind: "note", value: (p) => p.note ?? "" },
    ], d.payments),
    tableSheet(SHEETS.packages.name, [SHEETS.packages.name, note], [
      { header: H("packages", 0), width: 13, kind: "date", value: (k) => toCairoDate(k.created_at) },
      { header: H("packages", 1), width: 22, value: (k) => name(k.client_id) },
      { header: H("packages", 2), width: 30, value: (k) => k.name },
      { header: H("packages", 3), width: 13, kind: "money", sum: true, value: (k) => k.price },
    ], d.packages),
    tableSheet(SHEETS.expenses.name, [SHEETS.expenses.name, note], [
      { header: H("expenses", 0), width: 13, kind: "date", value: (e) => e.spent_at },
      { header: H("expenses", 1), width: 26, value: (e) => e.title },
      { header: H("expenses", 2), width: 16, value: (e) => e.category ?? "" },
      { header: H("expenses", 3), width: 8, value: (e) => (e.monthly ? "شهري" : "") },
      { header: H("expenses", 4), width: 13, kind: "money", sum: true, value: (e) => e.amount },
    ], d.expenses),
    tableSheet(SHEETS.appointments.name, [SHEETS.appointments.name, note], [
      { header: H("appointments", 0), width: 18, value: (a) => time(a.starts_at) },
      { header: H("appointments", 1), width: 22, value: (a) => name(a.client_id) },
      { header: H("appointments", 2), width: 34, value: (a) => a.title },
    ], d.appointments),
  ];
  return xlsxResponse(buildXlsx(sheets), `ebtikar-backup-${d.today}.xlsx`, `نسخة احتياطية ابتكار ${d.today}.xlsx`);
}
