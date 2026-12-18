"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Archive, ArchiveRestore, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { archiveClient, deleteClient } from "@/app/actions";
import { Confirm, Drawer } from "./modal";
import { ClientForm } from "./forms/client-form";
import { toast } from "./toast";
import type { Client } from "@/lib/types";

export function ClientActions({ client, waText }: { client: Client; waText: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const wa = client.phone ? `https://wa.me/${client.phone.startsWith("+") ? client.phone.slice(1) : `2${client.phone}`}${waText ? `?text=${encodeURIComponent(waText)}` : ""}` : null;
  return (
    <div className="flex flex-wrap gap-2">
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
          <MessageCircle className="size-4 text-ok" /> {waText ? "تذكير بالمستحقات" : "واتساب"}
        </a>
      )}
      <Drawer
        title="تعديل العميل"
        trigger={(open) => (
          <button className="btn btn-secondary btn-sm" onClick={open}>
            <Pencil className="size-4" /> تعديل
          </button>
        )}
      >
        {(close) => <ClientForm client={client} onDone={close} />}
      </Drawer>
      <button
        className="btn btn-secondary btn-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await archiveClient(client.id, !client.archived);
            toast(client.archived ? "أُعيد العميل للقائمة النشطة" : "تمت أرشفة العميل");
          })
        }
      >
        {client.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} {client.archived ? "إلغاء الأرشفة" : "أرشفة"}
      </button>
      <Confirm
        title={`حذف ${client.name}؟`}
        text="سيُحذف العميل مع كل مهامه وباقاته ودفعاته نهائيًا. إن أردت إخفاءه فقط استخدم «أرشفة»."
        confirmLabel="حذف نهائي"
        onConfirm={async () => {
          const e = await deleteClient(client.id);
          if (e) toast(e, "bad");
          else {
            toast("تم حذف العميل");
            router.push("/clients");
          }
        }}
        trigger={(open) => (
          <button className="btn btn-danger-ghost btn-sm" onClick={open}>
            <Trash2 className="size-4" /> حذف
          </button>
        )}
      />
    </div>
  );
}
