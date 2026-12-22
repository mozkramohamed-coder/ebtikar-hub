"use client";

import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, EllipsisVertical, FileText, MessageCircle, Pencil, ReceiptText, Rows3, Trash2 } from "lucide-react";
import { archiveClient, deleteClient } from "@/app/actions";
import { waLink } from "@/lib/whatsapp";
import type { Client } from "@/lib/types";
import { openForm } from "./form-host";
import { Menu } from "./menu";
import { confirm } from "./modal";
import { toast } from "./toast";

export function ClientActions({ client, waText }: { client: Client; waText: string | null }) {
  const router = useRouter();
  const archive = async (v: boolean) => {
    const e = await archiveClient(client.id, v).catch(() => "تعذّر الاتصال.");
    if (e) return toast(e, "bad");
    toast(v ? "تمت أرشفة العميل" : "عاد العميل إلى القائمة النشطة", "ok", { label: "تراجع", run: () => void archiveClient(client.id, !v) });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {client.phone && (
        <a href={waLink(client.phone, waText ?? undefined)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
          <MessageCircle className="size-4 text-ok" aria-hidden /> {waText ? "تذكير بالمستحقات" : "واتساب"}
        </a>
      )}
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openForm({ kind: "client", item: client })}>
        <Pencil className="size-4" aria-hidden /> تعديل
      </button>
      <Menu
        label="خيارات العميل"
        className="icon-btn !size-9 border border-line-2"
        items={[
          { label: "إضافة عدة مهام", icon: Rows3, href: `/tasks/bulk?client=${client.id}` },
          { label: "كشف حساب", icon: FileText, href: `/reports?client=${client.id}&period=all` },
          { label: "كشف مستحقات", icon: ReceiptText, href: `/clients/${client.id}/invoice` },
          { label: client.archived ? "إلغاء الأرشفة" : "أرشفة", icon: client.archived ? ArchiveRestore : Archive, onSelect: () => archive(!client.archived) },
          {
            label: "حذف",
            icon: Trash2,
            danger: true,
            onSelect: async () => {
              const ok = await confirm({
                title: `حذف ${client.name}؟`,
                text: "سيُحذف العميل مع كل مهامه وباقاته ودفعاته نهائيًا. إن أردت إخفاءه فقط فاستخدم «أرشفة».",
                confirmLabel: "حذف نهائي",
              });
              if (!ok) return;
              router.push("/clients");
              const e = await deleteClient(client.id).catch(() => "تعذّر الاتصال. لم يُحذف العميل.");
              toast(e ?? "تم حذف العميل", e ? "bad" : "ok");
            },
          },
        ]}
      >
        <EllipsisVertical className="size-4" />
      </Menu>
    </div>
  );
}
