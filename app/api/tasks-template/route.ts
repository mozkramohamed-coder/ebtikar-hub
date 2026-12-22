import { getData } from "@/lib/data";
import { buildTemplate } from "@/lib/task-sheet";
import { appOpts } from "@/lib/view";
import { xlsxResponse } from "@/lib/xlsx";

export const dynamic = "force-dynamic";

/** قالب إكسل لإضافة المهام دفعة واحدة، بقوائم عملاء المستخدم نفسه */
export async function GET() {
  const o = appOpts(await getData());
  const live = <T extends { hidden?: boolean }>(xs: T[]) => xs.filter((x) => !x.hidden);
  return xlsxResponse(await buildTemplate({ ...o, clients: live(o.clients), packages: live(o.packages) }), "ebtikar-tasks-template.xlsx", "قالب المهام.xlsx");
}
