import "server-only";
import { PKG_PREFIX } from "./balance";
import { allTypes } from "./constants";
import type { Data } from "./data";

/** الخيارات التي تحتاجها النماذج (أسماء فقط، بلا بيانات مالية زائدة) */
export function formOpts(d: Data) {
  return {
    clients: d.clients.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })),
    packages: d.packages.filter((k) => k.status === "active").map((k) => ({ id: k.id, name: k.name, client_id: k.client_id })),
    types: allTypes(d.tasks),
  };
}

/** البنود المستحقة لكل عميل لاختيارها عند تسجيل دفعة */
export function dueOpts(d: Data) {
  const out: { key: string; client_id: string; title: string; remaining: number }[] = [];
  for (const t of d.tasks) {
    if (t.package_id) continue;
    const r = d.ledgers.get(t.client_id)?.taskRemaining.get(t.id) ?? 0;
    if (r > 0) out.push({ key: t.id, client_id: t.client_id, title: t.title, remaining: r });
  }
  for (const k of d.packages) {
    const key = `${PKG_PREFIX}${k.id}`;
    const r = d.ledgers.get(k.client_id)?.taskRemaining.get(key) ?? 0;
    if (r > 0) out.push({ key, client_id: k.client_id, title: `باقة: ${k.name}`, remaining: r });
  }
  return out;
}
