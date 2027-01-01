"use server";

import { z } from "zod";
import { balances, balancesReady, owedAdvances, payroll } from "@/lib/accounts";
import { METHODS } from "@/lib/constants";
import { getData, requireUser } from "@/lib/data";
import { fmtMonth, fmtNum, monthOf, round2 } from "@/lib/format";
import { notifyLater } from "@/lib/notify";
import { idOf, refresh, save, type ActionState } from "@/lib/save";
import { isEmployee } from "@/lib/team";
import { balancesSchema, entrySchema, fieldErrors, formObject, moveSchema, payslipSchema, staffSchema } from "@/lib/validation";
import type { Method, Payslip, Staff, StaffEntry } from "@/lib/types";

const uuid = z.string().uuid();
const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const no = (message: string) => ({ error: { message, show: true } });

async function requireOwner() {
  const r = await requireUser();
  if (isEmployee(r.user)) throw new Error("forbidden");
  return r;
}

/** كشوف موظف واحد وسلفه، لفحص القواعد قبل الحفظ (RLS تمنع قراءة موظفي غيره) */
async function bookOf(staffId: string) {
  const { sb } = await requireOwner();
  const [s, p, e] = await Promise.all([
    sb.from("staff").select("id, member_id, name, show_slip").eq("id", uuid.parse(staffId)).maybeSingle(),
    sb.from("payslips").select("id, staff_id, month, advance").eq("staff_id", staffId).limit(1000),
    sb.from("staff_entries").select("id, staff_id, kind, amount, month").eq("staff_id", staffId).limit(1000),
  ]);
  if (s.error || p.error || e.error) throw new Error("staff read failed");
  const payslips = (p.data ?? []).map((x) => ({ ...x, advance: Number(x.advance) })) as Payslip[];
  const entries = (e.data ?? []).map((x) => ({ ...x, amount: Number(x.amount) })) as StaffEntry[];
  return { sb, staff: s.data as Pick<Staff, "id" | "member_id" | "name" | "show_slip"> | null, payslips, entries, owed: Math.max(0, owedAdvances(payslips, entries).get(staffId) ?? 0) };
}

// ---------- الموظفون ----------
export async function saveStaff(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireOwner();
  return save(staffSchema, fd, (d, id) => (id ? sb.from("staff").update(d).eq("id", id) : sb.from("staff").insert(d).select("id").single()), idOf(fd) ? "تم حفظ البيانات." : "أُضيف إلى المرتبات.");
}

export async function setStaffActive(id: string, active: boolean): Promise<string | null> {
  const { sb } = await requireOwner();
  const { error } = await sb.from("staff").update({ active: !!active }).eq("id", uuid.parse(id));
  refresh();
  return error ? "تعذّر الحفظ. حاول مرة أخرى." : null;
}

export async function deleteStaff(id: string): Promise<string | null> {
  const { sb, staff, payslips, entries } = await bookOf(id);
  if (!staff) return null;
  if (payslips.length || entries.length) return "له مرتبات أو سلف مسجلة. أوقفه بدل الحذف حتى تبقى حساباتك صحيحة.";
  const { error } = await sb.from("staff").delete().eq("id", staff.id);
  refresh();
  return error ? "تعذّر الحذف. حاول مرة أخرى." : null;
}

// ---------- السلف والمكافآت والخصومات ----------
const PAID_MONTH = (m: string) => `صُرف مرتب ${fmtMonth(m)} لهذا الموظف. اختر شهرًا آخر، أو ألغِ صرفه أولًا.`;
const ADVANCE_USED = "خُصمت هذه السلفة من مرتب صُرف. ألغِ صرف المرتب أولًا.";

export async function saveEntry(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  return save(
    entrySchema,
    fd,
    async ({ request_id, ...d }, id) => {
      const { sb, staff, payslips, entries, owed } = await bookOf(d.staff_id);
      if (!staff) return { error: { message: "staff_not_found" } };
      const row = { ...d, month: d.kind === "advance" ? monthOf(d.on_date!) : d.month };
      const paid = (m: string) => payslips.some((p) => p.month === m);
      if (row.kind !== "advance" && paid(row.month)) return no(PAID_MONTH(row.month));
      if (id) {
        const old = entries.find((e) => e.id === id);
        // تغيير صاحب الحركة قد يترك سلفة مخصومة بلا أصل
        if (!old) return no("لا يمكن نقل الحركة إلى موظف آخر. احذفها وسجّلها من جديد.");
        if (old.kind !== "advance" && paid(old.month)) return no(PAID_MONTH(old.month));
        if (old.kind === "advance" && owed - old.amount + (row.kind === "advance" ? row.amount : 0) < -0.001) return no(ADVANCE_USED);
        return sb.from("staff_entries").update(row).eq("id", id);
      }
      if (request_id) {
        const { data: r } = await sb.from("member_requests").select("member_id, type, status").eq("id", request_id).maybeSingle();
        if (!r || r.member_id !== staff.member_id || r.type !== "advance" || r.status !== "approved") return { error: { message: "request_not_found" } };
      }
      const res = await sb.from("staff_entries").insert({ ...row, request_id }).select("id").single();
      return res.error?.code === "23505" ? no("سُجّلت سلفة هذا الطلب من قبل.") : res;
    },
    fd.get("kind") === "advance" ? "سُجّلت السلفة، وستُخصم من المرتب." : "تم الحفظ، وسيظهر في المرتب.",
  );
}

export async function deleteEntry(id: string): Promise<string | null> {
  const { sb } = await requireOwner();
  const { data: e } = await sb.from("staff_entries").select("staff_id").eq("id", uuid.parse(id)).maybeSingle();
  if (!e) return null;
  const { payslips, entries, owed } = await bookOf(e.staff_id);
  const old = entries.find((x) => x.id === id);
  if (old?.kind === "advance" && owed - old.amount < -0.001) return ADVANCE_USED;
  if (old && old.kind !== "advance" && payslips.some((p) => p.month === old.month)) return PAID_MONTH(old.month);
  const { error } = await sb.from("staff_entries").delete().eq("id", id);
  refresh();
  return error ? "تعذّر الحذف. حاول مرة أخرى." : null;
}

// ---------- صرف المرتبات ----------
/** يصل للموظف فقط إن سمح صاحب النشاط بظهور كشف راتبه، وبلا مبلغ في الإشعار نفسه */
function tellPaid(staff: Pick<Staff, "member_id" | "show_slip">[], month: string) {
  for (const s of staff)
    if (s.member_id && s.show_slip)
      notifyLater({ userId: s.member_id, kind: "salary", title: `صُرف مرتب ${fmtMonth(month)}`, body: "التفاصيل في حسابك.", url: "/my/account#salary", dedupeKey: `salary:${month}`, email: { subject: `صُرف مرتب ${fmtMonth(month)}`, cta: "عرض التفاصيل" } });
}

export async function saveSalary(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireOwner();
  return save(
    payslipSchema,
    fd,
    async (d, id) => {
      const { sb, staff, payslips, owed } = await bookOf(d.staff_id);
      if (!staff) return { error: { message: "staff_not_found" } };
      const old = id ? payslips.find((p) => p.id === id) : null;
      if (id && !old) return no("هذا المرتب لم يعد موجودًا. حدّث الصفحة.");
      const max = round2(owed + (old?.advance ?? 0));
      if (d.advance > max + 0.001) return no(max ? `السلف القائمة على الموظف ${fmtNum(max, 2)} ج.م فقط.` : "لا سلف قائمة على هذا الموظف.");
      const res = id ? await sb.from("payslips").update(d).eq("id", id) : await sb.from("payslips").insert(d).select("id").single();
      if (res.error?.code === "23505") return no(`صُرف مرتب ${fmtMonth(d.month)} لهذا الموظف من قبل.`);
      if (!res.error && !id) tellPaid([staff], d.month);
      return res;
    },
    idOf(fd) ? "تم حفظ التعديل." : "صُرف المرتب.",
  );
}

/** يصرف كل مرتبات الشهر المتبقية بقيمها المحسوبة. إدخال واحد: إما تُسجَّل كلها أو لا شيء */
export async function payAll(month: string, method: Method): Promise<{ error?: string; ids: string[] }> {
  const { sb } = await requireOwner();
  const m = MONTH.safeParse(month);
  if (!m.success || !METHODS.includes(method)) return { ids: [], error: "بيانات غير صحيحة." };
  const d = await getData();
  const rows = payroll(d, m.data).filter((r) => !r.slip);
  if (!rows.length) return { ids: [], error: "كل مرتبات هذا الشهر صُرفت بالفعل." };
  const { data, error } = await sb
    .from("payslips")
    .insert(rows.map((r) => ({ staff_id: r.staff.id, month: r.month, base: r.base, bonus: r.bonus, deduction: r.deduction, advance: r.advance, method, paid_at: d.today })))
    .select("id");
  refresh();
  if (error) return { ids: [], error: error.code === "23505" ? "صُرف بعضها من قبل. حُدّثت الصفحة، راجعها وأعد المحاولة." : "تعذّر الصرف. لم يُسجَّل شيء." };
  tellPaid(rows.map((r) => r.staff), m.data);
  return { ids: (data ?? []).map((x) => x.id as string) };
}

export async function undoSalaries(ids: string[]): Promise<string | null> {
  const { sb } = await requireOwner();
  const { error } = await sb.from("payslips").delete().in("id", z.array(uuid).min(1).max(500).parse(ids));
  refresh();
  return error ? "تعذّر إلغاء الصرف. حاول مرة أخرى." : null;
}

// ---------- الحركات الأخرى والأرصدة ----------
export async function saveMove(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireOwner();
  return save(moveSchema, fd, (d, id) => (id ? sb.from("cash_moves").update(d).eq("id", id).neq("kind", "adjust") : sb.from("cash_moves").insert(d).select("id").single()), idOf(fd) ? "تم حفظ الحركة." : "تم تسجيل الحركة.");
}

export async function deleteMove(id: string): Promise<string | null> {
  const { sb } = await requireOwner();
  const { error } = await sb.from("cash_moves").delete().eq("id", uuid.parse(id));
  refresh();
  return error ? "تعذّر الحذف. حاول مرة أخرى." : null;
}

/** يكتب صاحب النشاط ما معه فعلًا، فنسجّل الفرق تصحيحًا لا يدخل في الربح */
export async function saveBalances(_: ActionState, fd: FormData): Promise<ActionState> {
  const { sb } = await requireOwner();
  const values = formObject(fd);
  const p = balancesSchema.safeParse(values);
  if (!p.success) return { ok: false, errors: fieldErrors(p.error), values };
  const d = await getData();
  const now = balances(d);
  const rows = METHODS.map((method) => ({ kind: "adjust", method, amount: round2(p.data[method] - now[method]), moved_at: d.today })).filter((r) => r.amount !== 0);
  if (!rows.length && balancesReady(d.moves)) return { ok: true, message: "الأرصدة مطابقة، لا تغيير.", stamp: Date.now() };
  const { error } = await sb.from("cash_moves").insert(rows.length ? rows : [{ kind: "adjust", method: "cash", amount: 0, moved_at: d.today }]);
  if (error) return { ok: false, message: "تعذّر الحفظ. تحقق من اتصالك وحاول مرة أخرى.", values };
  refresh();
  return { ok: true, message: "تم ضبط الأرصدة.", stamp: Date.now() };
}
