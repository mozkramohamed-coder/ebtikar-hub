import { getData } from "@/lib/data";
import { monthOf, toCairoDate, validDate, validMonth } from "@/lib/format";
import { AddButton } from "@/components/add-buttons";
import { Calendar, type CalEvent } from "@/components/calendar";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "التقويم" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; day?: string }> }) {
  const sp = await searchParams;
  const d = await getData();
  const ym = validMonth(sp.m) ? sp.m : monthOf(d.today);
  const sel = validDate(sp.day) && monthOf(sp.day) === ym ? sp.day : ym === monthOf(d.today) ? d.today : `${ym}-01`;
  const name = (id: string | null) => (id ? (d.clientMap.get(id)?.name ?? "") : "");
  const events: CalEvent[] = [
    ...d.appointments.map((appt) => ({ kind: "appt" as const, date: toCairoDate(appt.starts_at), client: name(appt.client_id), appt })),
    ...d.tasks.filter((t) => t.due_date && t.status !== "done").map((task) => ({ kind: "task" as const, date: task.due_date!, client: name(task.client_id), task })),
  ].filter((e) => monthOf(e.date) === ym);

  return (
    <>
      <PageHeader title="التقويم" subtitle="المواعيد ومواعيد تسليم المهام في مكان واحد." actions={<AddButton kind="appointment" />} />
      <Calendar key={`${ym}-${sp.day ?? ""}`} ym={ym} today={d.today} initial={sel} events={events} />
    </>
  );
}
