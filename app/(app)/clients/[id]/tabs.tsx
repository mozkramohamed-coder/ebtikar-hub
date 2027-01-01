import { AtSign, Building2, CalendarClock, Globe, MapPin, UserRound, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { getData, requireUser } from "@/lib/data";
import { siteUrl } from "@/lib/env";
import { fmtNum } from "@/lib/format";
import { EMPTY_STRATEGY, hasStrategy, SHARE_COLS, type ShareSettings, type Strategy } from "@/lib/strategy";
import type { Client } from "@/lib/types";
import { RichText } from "@/components/rich-text";
import { SharePanel } from "@/components/share-panel";
import { StrategyAccess } from "@/components/strategy-access";
import { StrategyEditor } from "@/components/strategy-editor";
import { Section } from "@/components/ui";

/** بطاقة التفاصيل؛ لا تظهر إلا إن كان فيها شيء */
export function ClientDetails({ c }: { c: Client }) {
  const rows = (
    [
      [Building2, "النوع", c.kind && (c.kind === "company" ? "شركة" : "شخص")],
      [CalendarClock, "يوم الدفع", c.pay_day && `يوم ${fmtNum(c.pay_day)} من كل شهر`],
      [UserRound, "المسؤول", c.contact_name],
      [AtSign, "البريد", c.email && <a key="e" href={`mailto:${c.email}`} className="link" dir="ltr">{c.email}</a>],
      [Globe, "الموقع", c.website && <a key="w" href={c.website} target="_blank" rel="noopener noreferrer" className="link" dir="ltr">{c.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</a>],
      [MapPin, "العنوان", c.address],
    ] as [LucideIcon, string, ReactNode][]
  ).filter(([, , v]) => v);
  if (!rows.length && !c.about) return null;
  return (
    <Section title="التفاصيل">
      <dl className="space-y-3 text-sm">
        {rows.map(([Icon, k, v]) => (
          <div key={k} className="flex items-start gap-2.5">
            <Icon className="mt-0.5 size-[18px] shrink-0 text-ink-3" aria-hidden />
            <dt className="w-20 shrink-0 text-ink-3">{k}</dt>
            <dd className="min-w-0 flex-1 font-semibold wrap-anywhere">{v}</dd>
          </div>
        ))}
      </dl>
      {c.about && <RichText text={c.about} className={`text-sm text-ink-2 ${rows.length ? "mt-4 border-t border-line pt-3" : ""}`} />}
    </Section>
  );
}

export async function StrategyTab({ id }: { id: string }) {
  const [d, { sb }] = await Promise.all([getData(), requireUser()]);
  const [st, seen, share] = await Promise.all([
    sb.from("client_strategies").select("sections, files, updated_at").eq("client_id", id).maybeSingle(),
    sb.from("strategy_viewers").select("member_id").eq("client_id", id),
    sb.from("client_shares").select("active, show_strategy").eq("client_id", id).maybeSingle(),
  ]);
  const error = st.error ?? seen.error ?? share.error;
  if (error) throw new Error(error.message);
  return (
    <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <StrategyEditor clientId={id} strategy={(st.data as Strategy | null) ?? EMPTY_STRATEGY} />
      <StrategyAccess
        clientId={id}
        members={(d.team ?? []).map((m) => ({ id: m.id, name: m.name, title: m.title, active: m.active }))}
        viewers={(seen.data ?? []).map((v) => v.member_id as string)}
        client={share.data?.show_strategy ?? false}
        linkActive={share.data?.active ?? false}
      />
    </div>
  );
}

export async function ShareTab({ id }: { id: string }) {
  const [d, { sb }] = await Promise.all([getData(), requireUser()]);
  const [share, st] = await Promise.all([sb.from("client_shares").select(SHARE_COLS).eq("client_id", id).maybeSingle(), sb.from("client_strategies").select("sections, files").eq("client_id", id).maybeSingle()]);
  if (share.error ?? st.error) throw new Error((share.error ?? st.error)!.message);
  const c = d.clientMap.get(id)!;
  return <SharePanel clientId={id} name={c.name} phone={c.phone} business={d.profile?.business_name || d.displayName} share={share.data as unknown as ShareSettings | null} strategyReady={hasStrategy(st.data as Strategy | null)} origin={siteUrl()} />;
}
