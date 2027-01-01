import { NextResponse, type NextRequest } from "next/server";
import { getData } from "@/lib/data";
import { buildTemplate } from "@/lib/task-sheet";
import { appOpts } from "@/lib/view";
import { xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

/** قالب إكسل لإضافة المهام دفعة واحدة، بقوائم المستخدم نفسه. مع ?client= يصبح خاصًا بعميل واحد */
export async function GET(req: NextRequest) {
  const d = await getData();
  const o = appOpts(d);
  const live = <T extends { hidden?: boolean }>(xs: T[]) => xs.filter((x) => !x.hidden);
  const id = req.nextUrl.searchParams.get("client");
  const client = id ? d.clientMap.get(id) : undefined;
  if (id && !client) return NextResponse.json({ error: "العميل غير موجود أو حُذف." }, { status: 404 });
  const packages = live(o.packages).filter((k) => !client || k.client_id === client.id);
  const bytes = await buildTemplate({ ...o, clients: live(o.clients), packages, team: live(o.team) }, client);
  return xlsxResponse(bytes, "ebtikar-tasks-template.xlsx", client ? `مهام ${client.name.replace(/[\\/:*?"<>|\s]+/g, " ").trim()}.xlsx` : "قالب المهام.xlsx");
}
