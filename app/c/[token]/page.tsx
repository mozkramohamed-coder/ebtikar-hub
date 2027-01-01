import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { CircleCheck, Download } from "lucide-react";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { fmtDate, fmtNum, money, toCairoDate, todayCairo } from "@/lib/format";
import { count } from "@/lib/plural";
import { clientPage, realVisit } from "@/lib/share";
import { hasStrategy } from "@/lib/strategy";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PrintButton } from "@/components/print-button";
import { RichText } from "@/components/rich-text";
import { StrategyView } from "@/components/strategy-view";
import { DueLabel } from "@/components/task-row";
import { Badge, ClientAvatar, Empty, Logo, Section } from "@/components/ui";

type P = { params: Promise<{ token: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await clientPage((await params).token);
  return { title: { absolute: p ? `${p.name} · ${p.business}` : "الرابط غير متاح" }, description: p ? `صفحة ${p.name} لدى ${p.business}` : undefined, referrer: "no-referrer", robots: { index: false, follow: false } };
}

const DONE_SHOWN = 30;

/** ما يراه العميل من رابطه الخاص، بلا حساب */
export default async function SharedPage({ params }: P) {
  const [{ token }, h, jar] = await Promise.all([params, headers(), cookies()]);
  const p = await clientPage(token);
  if (!p) notFound();
  if (realVisit(h.get("user-agent"), jar.getAll().map((c) => c.name))) after(async () => void (await supabaseAdmin().from("client_shares").update({ viewed_at: new Date().toISOString() }).eq("client_id", p.clientId)));
  const today = todayCairo();
  const open = p.tasks?.filter((t) => t.status !== "done") ?? [];
  const done = p.tasks?.filter((t) => t.status === "done") ?? [];
  const showStrategy = hasStrategy(p.strategy);
  const nothing = !p.message && !showStrategy && !p.tasks && !p.dues;

  return (
    <div className="min-h-dvh overflow-x-clip bg-page">
      <header className="bg-navy pb-16 pt-[calc(env(safe-area-inset-top)+20px)] text-white print:pb-6 print:text-ink">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4">
          <Logo white className="h-9 w-auto print:hidden" />
          <Logo className="hidden h-9 w-auto print:block" />
          <span className="min-w-0 truncate text-sm text-b-200 print:text-ink-2">{p.business}</span>
        </div>
      </header>
      <main id="main" className="mx-auto -mt-10 w-full max-w-3xl px-4 pb-14 print:mt-0">
        <section className="card flex flex-wrap items-center gap-4 p-4 animate-rise sm:p-5">
          <ClientAvatar name={p.name} logo={p.logo_path} className={p.logo_path ? "size-16 sm:size-20" : "size-14 text-xl"} eager />
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="text-xl font-bold break-words sm:text-2xl">{p.name}</h1>
            <p className="text-sm text-ink-3">{[p.tasks && open.length ? `${count(open.length, "task")} قيد العمل` : "", p.tasks && done.length ? `${fmtNum(done.length)} تم تسليمها` : ""].filter(Boolean).join(" · ") || `صفحتك لدى ${p.business}`}</p>
          </div>
          {!nothing && (
            <div className="no-print max-sm:w-full max-sm:*:w-full">
              <PrintButton />
            </div>
          )}
        </section>

        <div className="stagger mt-4 space-y-4">
          {nothing && (
            <div className="card">
              <Empty title="لا تفاصيل بعد" text={`سيضيف ${p.business} التفاصيل هنا قريبًا.`} />
            </div>
          )}
          {p.message && (
            <Section title="التفاصيل">
              <RichText text={p.message} className="text-ink-2" />
            </Section>
          )}
          {p.tasks && (
            <Section flush title="الأعمال الجارية">
              {open.length ? (
                <ul className="divide-y divide-line">
                  {open.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3.5 md:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold break-words">{t.title}</span>
                        {t.due_date && <span className="text-[13px] text-ink-3">التسليم: {t.due_date < today ? fmtDate(t.due_date) : <DueLabel task={t} today={today} />}</span>}
                      </span>
                      <Badge className={STATUS_COLORS[t.status]}>{STATUS_LABELS[t.status]}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-5 text-sm text-ink-3 md:px-5">لا أعمال جارية الآن.</p>
              )}
            </Section>
          )}
          {showStrategy && (
            <Section flush title="الاستراتيجية">
              <StrategyView
                sections={p.strategy!.sections}
                files={p.strategy!.files}
                fileAction={(f) => (
                  <a href={`/c/${token}/f/${f.path.split("/").pop()!.split(".")[0]}`} className="icon-btn !text-b-700" aria-label={`تنزيل ${f.name}`} title="تنزيل">
                    <Download className="size-[18px]" aria-hidden />
                  </a>
                )}
              />
            </Section>
          )}
          {p.dues && (
            <Section flush title="المبالغ المستحقة">
              {p.dues.total > 0 ? (
                <>
                  <ul className="divide-y divide-line">
                    {p.dues.items.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
                        <span className="min-w-0 break-words">{x.title}</span>
                        <span className="num shrink-0 font-bold">{fmtNum(x.remaining, 2)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="flex items-center justify-between gap-3 bg-navy px-4 py-4 text-white md:px-5">
                    <span className="font-semibold">الإجمالي</span>
                    <span className="num text-xl font-bold">{money(p.dues.total)}</span>
                  </p>
                </>
              ) : (
                <p className="flex items-center gap-2 px-4 py-5 font-semibold text-ok-ink md:px-5">
                  <CircleCheck className="size-5" aria-hidden /> لا مبالغ مستحقة عليك.
                </p>
              )}
            </Section>
          )}
          {done.length > 0 && (
            <Section flush title="ما تم تسليمه" hint={done.length > DONE_SHOWN ? `أحدث ${fmtNum(DONE_SHOWN)} من ${fmtNum(done.length)}` : undefined}>
              <ul className="divide-y divide-line">
                {done.slice(0, DONE_SHOWN).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <span className="min-w-0 break-words">{t.title}</span>
                    {t.completed_at && <span className="shrink-0 text-[13px] text-ink-3">{fmtDate(toCairoDate(t.completed_at))}</span>}
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <p className="mt-8 text-center text-[13px] text-ink-3">هذه الصفحة خاصة بك. لا ترسل رابطها لأحد لا تريد أن يراها.</p>
      </main>
    </div>
  );
}
