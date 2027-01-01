import "server-only";
import type { AppOpts } from "@/components/app-context";
import { PKG_PREFIX } from "./balance";
import { allTypes } from "./constants";
import { addMonths, monthOf } from "./format";
import type { Data } from "./data";

/** الخيارات التي تحتاجها النماذج (أسماء ومستحقات فقط) */
export function appOpts(d: Data): AppOpts {
  const dues: AppOpts["dues"] = [];
  for (const t of d.tasks) {
    if (t.package_id) continue;
    const r = d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0;
    if (r > 0) dues.push({ key: t.id, client_id: t.client_id, title: t.title, remaining: r });
  }
  for (const k of d.packages) {
    const key = `${PKG_PREFIX}${k.id}`;
    const r = d.ledgers.get(k.client_id)?.taskRemaining.get(key) ?? 0;
    if (r > 0) dues.push({ key, client_id: k.client_id, title: `باقة: ${k.name}`, remaining: r });
  }
  const from = addMonths(monthOf(d.today), -2);
  const recent = d.payslips.filter((p) => p.month >= from);
  return {
    clients: d.clients.map((c) => ({ id: c.id, name: c.name, hidden: c.archived || undefined })),
    packages: d.packages.map((k) => ({ id: k.id, name: k.name, client_id: k.client_id, hidden: k.status === "done" || undefined })),
    types: allTypes(d.tasks),
    dues,
    team: (d.team ?? []).map((m) => ({ id: m.id, name: m.name, hidden: !m.active || undefined })),
    staff: d.staff.map((s) => ({ id: s.id, name: s.name, member_id: s.member_id, hidden: !s.active || undefined, paid: recent.filter((p) => p.staff_id === s.id).map((p) => p.month) })),
    today: d.today,
    hub: d.hub,
    acc: d.acc,
  };
}
