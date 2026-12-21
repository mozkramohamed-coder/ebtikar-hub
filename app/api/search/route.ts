import { getData } from "@/lib/data";
import { STATUS_LABELS } from "@/lib/constants";
import { matches } from "@/lib/search";

export const dynamic = "force-dynamic";

/** بحث عام في المهام والباقات (العملاء والصفحات يُبحث فيها على الجهاز مباشرة) */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (!q) return Response.json({ tasks: [], packages: [] });
  const d = await getData();
  const name = (id: string) => d.clientMap.get(id)?.name ?? "";
  const tasks = d.tasks
    .filter((t) => matches(`${t.title} ${name(t.client_id)} ${t.notes ?? ""}`, q))
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done"))
    .slice(0, 8)
    .map((t) => ({ id: t.id, title: t.title, hint: `${name(t.client_id)} · ${STATUS_LABELS[t.status]}`, item: t }));
  const packages = d.packages
    .filter((k) => matches(`${k.name} ${name(k.client_id)}`, q))
    .slice(0, 4)
    .map((k) => ({ id: k.id, title: k.name, hint: name(k.client_id), client: k.client_id }));
  return Response.json({ tasks, packages }, { headers: { "Cache-Control": "private, no-store" } });
}
