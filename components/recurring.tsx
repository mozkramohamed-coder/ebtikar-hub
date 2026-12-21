"use client";

import { useTransition } from "react";
import { CalendarSync, Loader2, Repeat } from "lucide-react";
import { createSubscriptions, repeatFixedExpenses, undoExpenses, undoSubscriptions } from "@/app/actions";
import { fmtNum } from "@/lib/format";
import { count } from "@/lib/plural";
import { toast } from "./toast";

const undo = (fn: () => Promise<string | null>) => ({
  label: "تراجع",
  run: async () => {
    const e = await fn().catch(() => "تعذّر التراجع.");
    if (e) toast(e, "bad");
  },
});

function Banner({ icon: Icon, title, text, cta, pending, onClick }: { icon: typeof Repeat; title: string; text: string; cta: string; pending: boolean; onClick: () => void }) {
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 border-[color:var(--color-b-200)] bg-b-50 p-4 animate-rise">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-b-600 text-white">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-bold">{title}</p>
        <p className="text-sm leading-6 text-ink-2">{text}</p>
      </div>
      <button type="button" className="btn btn-primary btn-sm w-full sm:w-auto" disabled={pending} onClick={onClick}>
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {cta}
      </button>
    </div>
  );
}

const names = (xs: string[]) => (xs.length > 3 ? `${xs.slice(0, 3).join("، ")} و${fmtNum(xs.length - 3)} غيرهم` : xs.join("، "));

/** اشتراكات الشهر التي لم تُسجَّل بعد: باقة لكل عميل بضغطة واحدة */
export function SubscriptionsBanner({ clients }: { clients: { id: string; name: string; fee: number }[] }) {
  const [pending, start] = useTransition();
  if (!clients.length) return null;
  const total = clients.reduce((s, c) => s + c.fee, 0);
  return (
    <Banner
      icon={CalendarSync}
      title="اشتراكات هذا الشهر لم تُسجَّل بعد"
      text={`${names(clients.map((c) => c.name))} · الإجمالي ${fmtNum(total)} ج.م`}
      cta={clients.length === 1 ? "تسجيل الاشتراك" : "تسجيل الاشتراكات"}
      pending={pending}
      onClick={() =>
        start(async () => {
          const r = await createSubscriptions(clients.map((c) => c.id)).catch(() => ({ ids: [], error: "تعذّر الاتصال. لم يُسجَّل شيء." }));
          if (r.error) toast(r.error, "bad");
          else toast(`أُضيفت ${count(r.ids.length, "package")} لهذا الشهر`, "ok", undo(() => undoSubscriptions(r.ids)));
        })
      }
    />
  );
}

/** المصروفات الثابتة من الشهر الماضي التي لم تُسجَّل هذا الشهر */
export function FixedExpensesBanner({ items }: { items: { title: string; amount: number }[] }) {
  const [pending, start] = useTransition();
  if (!items.length) return null;
  return (
    <Banner
      icon={Repeat}
      title="مصروفات ثابتة لم تُسجَّل هذا الشهر"
      text={`${names(items.map((x) => x.title))} · الإجمالي ${fmtNum(items.reduce((s, x) => s + x.amount, 0))} ج.م`}
      cta="تسجيلها الآن"
      pending={pending}
      onClick={() =>
        start(async () => {
          const r = await repeatFixedExpenses().catch(() => ({ ids: [], error: "تعذّر الاتصال. لم يُسجَّل شيء." }));
          if (r.error) toast(r.error, "bad");
          else toast(`سُجِّل ${count(r.ids.length, "expense")}`, "ok", undo(() => undoExpenses(r.ids)));
        })
      }
    />
  );
}
