"use client";

import Link from "next/link";
import { useState } from "react";
import { Lock, UserRound } from "lucide-react";
import { saveShare, setViewer } from "@/app/client-actions";
import { count } from "@/lib/plural";
import { Switch } from "./switch";
import { toast } from "./toast";
import { Avatar, Section } from "./ui";

const OFFLINE = "تعذّر الاتصال. لم يتغير شيء.";

/** من يرى الاستراتيجية: مفتاح لكل موظف ومفتاح للعميل. الأصل أنها لك وحدك. */
export function StrategyAccess({ clientId, members, viewers, client, linkActive }: { clientId: string; members: { id: string; name: string; title?: string | null; active: boolean }[]; viewers: string[]; client: boolean; linkActive: boolean }) {
  const [on, setOn] = useState(() => new Set(viewers));
  const [forClient, setForClient] = useState(client);
  const [wait, setWait] = useState<string[]>([]);
  const hold = async (key: string, run: () => Promise<string | null>, undo: () => void, ok: string) => {
    setWait((w) => [...w, key]);
    const e = await run().catch(() => OFFLINE);
    setWait((w) => w.filter((x) => x !== key));
    if (e) undo();
    toast(e ?? ok, e ? "bad" : "ok");
  };
  const flip = (id: string, v: boolean) =>
    setOn((s) => {
      const c = new Set(s);
      if (v) c.add(id);
      else c.delete(id);
      return c;
    });
  const n = on.size;
  return (
    <Section title="من يرى الاستراتيجية؟" hint={n || forClient ? [n ? count(n, "member") : "", forClient ? "العميل" : ""].filter(Boolean).join(" و") + " بالإضافة إليك" : "أنت فقط"}>
      <div className="-my-3 divide-y divide-line">
        <Switch
          icon={UserRound}
          label="العميل"
          hint={
            forClient && !linkActive ? (
              <>
                لن تظهر له حتى تُفعّل رابطه من{" "}
                <Link href={`/clients/${clientId}?tab=share`} scroll={false} className="link">
                  صفحة العميل
                </Link>
              </>
            ) : (
              "تظهر في الصفحة التي ترسل رابطها إليه"
            )
          }
          on={forClient}
          disabled={wait.includes("client")}
          onChange={(v) => {
            setForClient(v);
            void hold("client", async () => ((r) => ("error" in r ? r.error : null))(await saveShare(clientId, { show_strategy: v })), () => setForClient(!v), v ? "ستظهر الاستراتيجية للعميل" : "أُخفيت الاستراتيجية عن العميل");
          }}
        />
        {members.map((m) => (
          <Switch
            key={m.id}
            lead={<Avatar name={m.name} className="size-9" />}
            label={m.name}
            hint={m.active ? m.title : "حساب موقوف"}
            on={on.has(m.id)}
            disabled={wait.includes(m.id)}
            onChange={(v) => {
              flip(m.id, v);
              void hold(m.id, () => setViewer(clientId, m.id, v), () => flip(m.id, !v), v ? `يستطيع ${m.name} رؤيتها الآن` : `أُخفيت عن ${m.name}`);
            }}
          />
        ))}
      </div>
      <p className="mt-5 flex items-start gap-2 rounded-xl bg-page p-3 text-[13px] leading-6 text-ink-2">
        <Lock className="mt-1 size-4 shrink-0" aria-hidden />
        {members.length ? "الموظف الجديد لا يرى أي استراتيجية حتى تسمح له هنا." : "عند إضافة موظفين يظهر هنا مفتاح لكل واحد منهم."}
      </p>
    </Section>
  );
}
