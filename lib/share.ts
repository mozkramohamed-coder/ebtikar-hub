import "server-only";
import { cache } from "react";
import { clientLedger } from "./balance";
import { dueItems } from "./filters";
import type { Strategy } from "./strategy";
import { supabaseAdmin } from "./supabase/admin";
import type { Package, Payment, Task, TaskStatus } from "./types";

/** صفحة العميل العامة. الأعمدة بالاسم، ولا يُقرأ إلا ما سمح صاحب النشاط بإظهاره. */
export interface ClientPage {
  clientId: string;
  ownerId: string;
  name: string;
  logo_path: string | null;
  business: string;
  message: string | null;
  strategy: Strategy | null;
  tasks: { id: string; title: string; status: TaskStatus; due_date: string | null; completed_at: string | null }[] | null;
  dues: { items: { id: string; title: string; remaining: number }[]; total: number } | null;
}

const row = cache(async (token: string) => {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const { data, error } = await supabaseAdmin()
    .from("client_shares")
    .select("client_id, owner_id, show_strategy, show_tasks, show_dues, message, clients!inner(name, logo_path)")
    .eq("token", token)
    .eq("active", true)
    .maybeSingle();
  if (error) {
    console.error("[share]", error.message);
    return null;
  }
  return data && { ...data, clients: data.clients as unknown as { name: string; logo_path: string | null } };
});

export const clientPage = cache(async (token: string): Promise<ClientPage | null> => {
  const s = await row(token);
  if (!s) return null;
  const db = supabaseAdmin();
  const id = s.client_id as string;
  const need = s.show_tasks || s.show_dues;
  const [prof, st, tasks, pays, pkgs] = await Promise.all([
    db.from("profiles").select("business_name, display_name").eq("id", s.owner_id).maybeSingle(),
    s.show_strategy ? db.from("client_strategies").select("sections, files, updated_at").eq("client_id", id).maybeSingle() : null,
    need ? db.from("tasks").select("id, client_id, package_id, title, status, price, due_date, completed_at, created_at").eq("client_id", id).order("created_at").order("id").limit(5000) : null,
    s.show_dues ? db.from("payments").select("id, client_id, task_id, package_id, amount").eq("client_id", id).order("id").limit(5000) : null,
    s.show_dues ? db.from("packages").select("id, client_id, name, price, status, created_at").eq("client_id", id).order("created_at").order("id").limit(5000) : null,
  ]);
  const error = [prof, st, tasks, pays, pkgs].find((r) => r?.error)?.error;
  if (error) throw new Error(error.message);
  const ts = (tasks?.data ?? []) as unknown as Task[];
  const ledger = s.show_dues ? clientLedger(ts, (pays?.data ?? []) as unknown as Payment[], (pkgs?.data ?? []) as unknown as Package[]) : null;
  return {
    clientId: id,
    ownerId: s.owner_id as string,
    name: s.clients.name,
    logo_path: s.clients.logo_path,
    business: prof.data?.business_name || prof.data?.display_name || "ابتكار",
    message: s.message as string | null,
    strategy: (st?.data as Strategy | null | undefined) ?? null,
    tasks: s.show_tasks
      ? ts
          .map((t) => ({ id: t.id, title: t.title, status: t.status, due_date: t.due_date, completed_at: t.completed_at }))
          .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.status === "done" ? (b.completed_at ?? "").localeCompare(a.completed_at ?? "") : (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")))
      : null,
    dues: ledger && {
      total: ledger.remaining,
      items: dueItems({ tasks: ts, packages: (pkgs?.data ?? []) as unknown as Package[], ledgers: new Map([[id, ledger]]) }, new Set([id])).map((x) => ({ id: x.id, title: x.title, remaining: x.remaining })),
    },
  };
});

const BOTS = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|curl|wget|python/i;
/** معاينة واتساب للرابط ليست فتحًا، وكذلك فتح صاحب النشاط له من جهازه */
export const realVisit = (ua: string | null, cookies: string[]) => !!ua && !BOTS.test(ua) && !cookies.some((c) => c.startsWith("sb-"));
