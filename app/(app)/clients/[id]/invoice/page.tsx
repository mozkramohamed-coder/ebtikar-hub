import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, CircleCheck, MessageCircle } from "lucide-react";
import { getData } from "@/lib/data";
import { dueItems } from "@/lib/filters";
import { fmtDateFull, fmtNum, money } from "@/lib/format";
import { duesText, waLink } from "@/lib/whatsapp";
import { STATUS_LABELS } from "@/lib/constants";
import { PrintButton } from "@/components/print-button";
import { ClientAvatar, Empty, Logo, PageHeader } from "@/components/ui";

type P = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params;
  const d = await getData();
  return { title: `كشف مستحقات ${d.clientMap.get(id)?.name ?? ""} ${d.today}` }; // يصبح اسم ملف الـ PDF
}

/** كشف مستحقات جاهز للطباعة أو الحفظ PDF أو الإرسال واتساب */
export default async function InvoicePage({ params }: P) {
  const { id } = await params;
  const d = await getData();
  const c = d.clientMap.get(id);
  if (!c) notFound();
  const l = d.ledgers.get(id)!;
  const items = dueItems(d, new Set([id]));
  const business = d.profile?.business_name || d.displayName;
  return (
    <>
      <Link href={`/clients/${id}`} className="no-print mb-3 inline-flex h-9 max-w-full items-center gap-1 text-sm font-semibold text-ink-2 hover:text-b-700">
        <ArrowRight className="size-4 shrink-0" aria-hidden /> <span className="truncate">{c.name}</span>
      </Link>
      <div className="no-print">
        <PageHeader
          title="كشف مستحقات"
          subtitle="اطبعه أو احفظه PDF، أو أرسل تفاصيله على واتساب."
          actions={
            items.length > 0 && (
              <>
                {c.phone && (
                  <a href={waLink(c.phone, duesText(c.name, items, l.remaining, d.profile?.business_name))} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                    <MessageCircle className="size-[18px] text-ok" aria-hidden /> إرسال واتساب
                  </a>
                )}
                <PrintButton primary />
              </>
            )
          }
        />
      </div>
      {items.length === 0 ? (
        <div className="card">
          <Empty icon={CircleCheck} title="لا شيء مستحق على هذا العميل" text={l.advance > 0 ? `بل له رصيد مقدّم ${money(l.advance)}.` : "كل البنود مدفوعة بالكامل."} />
        </div>
      ) : (
        <article className="card breakable mx-auto max-w-[800px] p-5 animate-rise sm:p-10 print:max-w-none print:border-0 print:p-0">
          <header className="flex items-start justify-between gap-4 border-b-2 border-navy pb-5">
            <div className="min-w-0">
              <p className="text-xl font-bold sm:text-2xl">{business}</p>
              <p className="mt-1 text-sm text-ink-3">كشف مستحقات · {fmtDateFull(d.today)}</p>
            </div>
            <Logo className="h-10 w-auto shrink-0 sm:h-12" />
          </header>
          <div className="my-6 flex items-center gap-4">
            {c.logo_path && <ClientAvatar name={c.name} logo={c.logo_path} className="size-14" eager />}
            <div className="min-w-0">
            <p className="text-sm text-ink-3">إلى</p>
            <p className="text-lg font-bold">{c.name}</p>
            {c.phone && (
              <p className="num text-end text-sm text-ink-2" dir="ltr">
                {c.phone}
              </p>
            )}
            </div>
          </div>
          <table className="w-full">
            <thead className="bg-page">
              <tr>
                <th className="th">البند</th>
                <th className="th text-end max-sm:hidden print:table-cell">السعر</th>
                <th className="th text-end max-sm:hidden print:table-cell">المدفوع</th>
                <th className="th text-end">المتبقي</th>
              </tr>
            </thead>
            <tbody>
              {items.map((x) => (
                <tr key={x.id}>
                  <td className="td wrap-anywhere">
                    <span className="font-semibold">{x.title}</span>
                    <span className="block text-xs text-ink-3">{x.kind === "package" && x.status !== "done" ? "باقة جارية" : STATUS_LABELS[x.status]}</span>
                  </td>
                  <td className="td num text-end max-sm:hidden print:table-cell">{fmtNum(x.price, 2)}</td>
                  <td className="td num text-end text-ink-2 max-sm:hidden print:table-cell">{fmtNum(x.paid, 2)}</td>
                  <td className="td num text-end font-bold">{fmtNum(x.remaining, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-navy px-5 py-4 text-white">
            <span className="font-semibold">الإجمالي المستحق</span>
            <span className="num text-xl font-bold sm:text-2xl">{money(l.remaining)}</span>
          </div>
          <p className="mt-6 text-center text-sm text-ink-3">شكرًا لتعاملكم معنا.</p>
        </article>
      )}
    </>
  );
}
