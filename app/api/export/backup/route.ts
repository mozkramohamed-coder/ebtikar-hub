import { getData, requireUser } from "@/lib/data";
import { ENTRY_LABELS, METHOD_LABELS, MOVE_LABELS, STATUS_LABELS, typeLabel } from "@/lib/constants";
import { fmtDateFull, toCairoDate } from "@/lib/format";
import { SHEETS, staffLabels, STOPPED, UNPAID } from "@/lib/backup";
import { fetchAll } from "@/lib/fetch-all";
import type { StrategySection } from "@/lib/strategy";
import { buildXlsx, tableSheet, xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

/** نسخة احتياطية كاملة بنفس صيغة ملف الاستيراد، فيمكن رفعها مرة أخرى كما هي */
export async function GET() {
  const [d, { sb }] = await Promise.all([getData(), requireUser()]);
  const strategies = d.hub ? await fetchAll<{ client_id: string; sections: StrategySection[] }>((a, b) => sb.from("client_strategies").select("client_id, sections").order("client_id").range(a, b)) : [];
  const name = (id: string | null) => (id ? d.clientMap.get(id)?.name ?? "" : "");
  const labels = staffLabels(d.staff);
  const who = (id: string) => labels.get(id) ?? "";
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
      { header: H("clients", 5), width: 11, value: (c) => (c.kind === "company" ? "شركة" : c.kind === "person" ? "شخص" : "") },
      { header: H("clients", 6), width: 10, value: (c) => (c.pay_day ? String(c.pay_day) : "") },
      { header: H("clients", 7), width: 18, value: (c) => c.contact_name ?? "" },
      { header: H("clients", 8), width: 24, value: (c) => c.email ?? "" },
      { header: H("clients", 9), width: 26, value: (c) => c.website ?? "" },
      { header: H("clients", 10), width: 26, value: (c) => c.address ?? "" },
      { header: H("clients", 11), width: 40, kind: "note", value: (c) => c.about ?? "" },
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
      { header: H("expenses", 5), width: 14, value: (e) => (e.method ? METHOD_LABELS[e.method] : "") },
      { header: H("expenses", 6), width: 11, value: (e) => (e.paid === false ? UNPAID : "") },
    ], [...d.bills, ...d.expenses]),
    ...(d.staff.length
      ? [
          tableSheet(SHEETS.staff.name, [`${SHEETS.staff.name}: الموظفون`, note], [
            { header: H("staff", 0), width: 24, value: (s) => who(s.id) },
            { header: H("staff", 1), width: 20, value: (s) => s.title ?? "" },
            { header: H("staff", 2), width: 13, kind: "money", sum: true, value: (s) => s.salary },
            { header: H("staff", 3), width: 13, kind: "date", value: (s) => s.started_on },
            { header: H("staff", 4), width: 10, value: (s) => (s.active ? "" : STOPPED) },
          ], d.staff),
          tableSheet(SHEETS.payslips.name, [SHEETS.payslips.name, note], [
            { header: H("payslips", 0), width: 24, value: (p) => who(p.staff_id) },
            { header: H("payslips", 1), width: 11, value: (p) => p.month },
            { header: H("payslips", 2), width: 13, kind: "money", sum: true, value: (p) => p.base },
            { header: H("payslips", 3), width: 13, kind: "money", sum: true, value: (p) => p.bonus },
            { header: H("payslips", 4), width: 13, kind: "money", sum: true, value: (p) => p.deduction },
            { header: H("payslips", 5), width: 13, kind: "money", sum: true, value: (p) => p.advance },
            { header: H("payslips", 6), width: 13, kind: "date", value: (p) => p.paid_at },
            { header: H("payslips", 7), width: 14, value: (p) => METHOD_LABELS[p.method] },
            { header: H("payslips", 8), width: 30, kind: "note", value: (p) => p.note ?? "" },
          ], d.payslips),
          tableSheet(SHEETS.entries.name, [SHEETS.entries.name, note], [
            { header: H("entries", 0), width: 24, value: (e) => who(e.staff_id) },
            { header: H("entries", 1), width: 10, value: (e) => ENTRY_LABELS[e.kind] },
            { header: H("entries", 2), width: 13, kind: "money", value: (e) => e.amount },
            { header: H("entries", 3), width: 11, value: (e) => e.month },
            { header: H("entries", 4), width: 13, kind: "date", value: (e) => e.on_date },
            { header: H("entries", 5), width: 14, value: (e) => METHOD_LABELS[e.method] },
            { header: H("entries", 6), width: 30, kind: "note", value: (e) => e.note ?? "" },
          ], d.entries),
        ]
      : []),
    ...(d.moves.length
      ? [
          tableSheet(SHEETS.moves.name, [SHEETS.moves.name, note], [
            { header: H("moves", 0), width: 13, kind: "date", value: (m) => m.moved_at },
            { header: H("moves", 1), width: 18, value: (m) => MOVE_LABELS[m.kind] },
            { header: H("moves", 2), width: 13, kind: "money", value: (m) => m.amount },
            { header: H("moves", 3), width: 14, value: (m) => METHOD_LABELS[m.method] },
            { header: H("moves", 4), width: 14, value: (m) => (m.to_method ? METHOD_LABELS[m.to_method] : "") },
            { header: H("moves", 5), width: 30, value: (m) => m.title ?? "" },
          ], d.moves),
        ]
      : []),
    tableSheet(SHEETS.appointments.name, [SHEETS.appointments.name, note], [
      { header: H("appointments", 0), width: 18, value: (a) => time(a.starts_at) },
      { header: H("appointments", 1), width: 22, value: (a) => name(a.client_id) },
      { header: H("appointments", 2), width: 34, value: (a) => a.title },
    ], d.appointments),
    ...(strategies.length
      ? [
          tableSheet(SHEETS.strategies.name, [SHEETS.strategies.name, note], [
            { header: H("strategies", 0), width: 22, value: (s) => s.client },
            { header: H("strategies", 1), width: 24, value: (s) => s.title },
            { header: H("strategies", 2), width: 80, kind: "note", value: (s) => s.body },
          ], strategies.flatMap((s) => s.sections.map((x) => ({ client: name(s.client_id), ...x })))),
        ]
      : []),
  ];
  return xlsxResponse(buildXlsx(sheets), `ebtikar-backup-${d.today}.xlsx`, `نسخة احتياطية ابتكار ${d.today}.xlsx`);
}
