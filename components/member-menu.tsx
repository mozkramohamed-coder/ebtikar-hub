"use client";

import { BriefcaseBusiness, EllipsisVertical, KeyRound, ListChecks, Send, Trash2, UserCheck, UserX } from "lucide-react";
import { deleteMember, resetMember, setMemberActive } from "@/app/team-actions";
import type { Member } from "@/lib/types";
import { openForm } from "./form-host";
import { Menu } from "./menu";
import { confirm } from "./modal";
import { toast } from "./toast";

const OFFLINE = "تعذّر الاتصال. لم يتغير شيء.";

export function MemberMenu({ m, hub, pending = false }: { m: Member; hub: boolean; /** دعوة لم تُقبل بعد */ pending?: boolean }) {
  const toggle = async () => {
    if (m.active && !(await confirm({ title: "إيقاف الحساب؟", text: `لن يستطيع ${m.name} الدخول أو رؤية مهامه حتى تعيد تفعيله. تبقى المهام والتسليمات كما هي.`, confirmLabel: "إيقاف" }))) return;
    const e = await setMemberActive(m.id, !m.active).catch(() => OFFLINE);
    toast(e ?? (m.active ? "أُوقف الحساب" : "أُعيد تفعيل الحساب"), e ? "bad" : "ok");
  };
  return (
    <Menu
      label={`خيارات ${m.name}`}
      items={[
        ...(hub ? [{ label: "البيانات والوصف الوظيفي", icon: BriefcaseBusiness, onSelect: () => openForm({ kind: "member", item: m }) }] : []),
        ...(pending
          ? [{ label: "إرسال رابط الدعوة", icon: Send, onSelect: () => openForm({ kind: "invited", who: { name: m.name, email: m.email } }) }]
          : [
              { label: "مهامه المفتوحة", icon: ListChecks, href: `/tasks?member=${m.id}` },
              {
                label: "كلمة مرور جديدة",
                icon: KeyRound,
                onSelect: async () => {
                  if (!(await confirm({ title: "إصدار كلمة مرور جديدة؟", text: `تتوقف كلمة المرور الحالية، ويُطلب من ${m.name} اختيار كلمة جديدة عند الدخول.`, confirmLabel: "إصدار" }))) return;
                  const r = await resetMember(m.id).catch(() => ({ error: OFFLINE }));
                  if ("error" in r) toast(r.error, "bad");
                  else openForm({ kind: "creds", creds: r.creds });
                },
              },
              { label: m.active ? "إيقاف الحساب" : "إعادة التفعيل", icon: m.active ? UserX : UserCheck, onSelect: () => void toggle() },
            ]),
        {
          label: pending ? "إلغاء الدعوة" : "حذف",
          icon: Trash2,
          danger: true,
          onSelect: async () => {
            let e: string | null = null;
            const ok = await confirm({
              title: pending ? "إلغاء الدعوة؟" : "حذف الموظف؟",
              text: pending ? `لن يستطيع ${m.name} الانضمام إلى فريقك. حسابه يبقى كما هو.` : `يخرج ${m.name} من فريقك نهائيًا وتعود مهامه المفتوحة إليك. ما سلّمه من ملفات يبقى مع المهام.`,
              ...(pending ? { confirmLabel: "إلغاء الدعوة", cancelLabel: "رجوع" } : {}),
              run: async () => {
                e = await deleteMember(m.id).catch(() => OFFLINE);
              },
            });
            if (ok) toast(e ?? (pending ? "أُلغيت الدعوة" : "حُذف الموظف"), e ? "bad" : "ok");
          },
        },
      ]}
    >
      <EllipsisVertical className="size-[18px]" />
    </Menu>
  );
}
