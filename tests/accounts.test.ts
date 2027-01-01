import assert from "node:assert/strict";
import { test } from "node:test";
import { balances, balancesReady, bookMonths, journal, netOf, owedAdvances, payroll, payrollDue, salaryCosts, totals, type Books } from "../lib/accounts";
import { parseBackup, SHEETS, staffLabels, UNPAID } from "../lib/backup";
import type { CashMove, Expense, Payment, Payslip, Staff, StaffEntry } from "../lib/types";
import { balancesSchema, entrySchema, expenseSchema, moveSchema, payslipSchema, staffSchema } from "../lib/validation";
import { buildXlsx, tableSheet } from "../lib/xlsx";

const at = "2026-12-01T10:00:00Z";
const staff = (o: Partial<Staff> = {}): Staff => ({ id: "s1", member_id: null, name: "موظف أ", title: null, salary: 6000, started_on: "2026-10-01", active: true, show_slip: false, ...o });
const slip = (o: Partial<Payslip> = {}): Payslip => ({ id: "p1", staff_id: "s1", month: "2026-11", base: 6000, bonus: 0, deduction: 0, advance: 0, method: "cash", paid_at: "2026-12-01", note: null, created_at: at, ...o });
const entry = (o: Partial<StaffEntry> = {}): StaffEntry => ({ id: "e1", staff_id: "s1", request_id: null, kind: "advance", amount: 1000, month: "2026-11", on_date: "2026-11-15", method: "cash", note: null, created_at: at, ...o });
const move = (o: Partial<CashMove> = {}): CashMove => ({ id: "m1", kind: "income", title: null, amount: 500, method: "cash", to_method: null, moved_at: "2026-12-02", created_at: at, ...o });
const pay = (o: Partial<Payment> = {}): Payment => ({ id: "y1", client_id: "c1", task_id: null, package_id: null, amount: 10000, method: "instapay", paid_at: "2026-12-03", note: null, created_at: at, ...o });
const exp = (o: Partial<Expense> = {}): Expense => ({ id: "x1", title: "إيجار", category: "إيجار ومرافق", amount: 2000, monthly: true, spent_at: "2026-12-01", created_at: at, method: "bank", paid: true, ...o });
const books = (o: Partial<Books> = {}): Books => ({ payments: [], expenses: [], staff: [staff()], payslips: [], entries: [], moves: [], ...o });
const dec = (d: string) => d.startsWith("2026-12");

test("كشف الراتب: الراتب + المكافآت − الخصومات − السلف", () => {
  const b = books({ entries: [entry(), entry({ id: "e2", kind: "bonus", amount: 750 }), entry({ id: "e3", kind: "deduction", amount: 200.5 }), entry({ id: "e4", kind: "bonus", amount: 99, month: "2026-12" })] });
  const [r] = payroll(b, "2026-11");
  assert.deepEqual([r.base, r.bonus, r.deduction, r.advance, r.net], [6000, 750, 200.5, 1000, 5549.5]);
});

test("السلفة تُحسب مرة واحدة: يوم صرفها، ثم تُخصم من الراتب", () => {
  const b = books({ entries: [entry()], payslips: [slip({ advance: 1000 })] });
  assert.equal(owedAdvances(b.payslips, b.entries).get("s1"), 0);
  // نوفمبر: السلفة ١٠٠٠، ديسمبر: باقي الراتب ٥٠٠٠، والمجموع راتب واحد كامل
  assert.equal(totals(b, (d) => d.startsWith("2026-11")).salaries, 1000);
  assert.equal(totals(b, dec).salaries, 5000);
  assert.equal(totals(b, () => true).salaries, 6000);
  assert.equal(salaryCosts(b.staff, b.payslips, b.entries).reduce((s, x) => s + x.amount, 0), 6000);
});

test("سلفة أكبر من الراتب: يُخصم منها بقدره، والباقي للشهر التالي، ولا راتب بالسالب", () => {
  const b = books({ entries: [entry({ amount: 9000 })] });
  const [r] = payroll(b, "2026-11");
  assert.deepEqual([r.advance, r.net, r.owed], [6000, 0, 9000]);
  const after = { ...b, payslips: [slip({ advance: 6000 })] };
  const [n] = payroll(after, "2026-12");
  assert.deepEqual([n.advance, n.net], [3000, 3000]);
  const [d] = payroll(books({ entries: [entry({ kind: "deduction", amount: 99999 })] }), "2026-11");
  assert.equal(d.net, 0);
});

test("من يظهر في كشف الشهر: من بدأ قبله أو فيه، والمتوقف فقط إن صُرف له", () => {
  const s = [staff(), staff({ id: "s2", started_on: "2026-12-20" }), staff({ id: "s3", active: false }), staff({ id: "s4", active: false })];
  const b = books({ staff: s, payslips: [slip({ staff_id: "s4" })] });
  assert.deepEqual(payroll(b, "2026-11").map((r) => r.staff.id), ["s1", "s4"]);
  assert.deepEqual(payroll(b, "2026-12").map((r) => r.staff.id), ["s1", "s2"]);
});

test("تذكير المرتبات: الشهر الماضي أولًا، والجاري من يوم ٢٥", () => {
  const b = books({ staff: [staff({ started_on: "2026-12-01" })] });
  assert.equal(payrollDue(b, "2026-12-24"), null);
  assert.equal(payrollDue(b, "2026-12-25")?.month, "2026-12");
  assert.equal(payrollDue(books(), "2026-12-26")?.month, "2026-11");
  assert.equal(payrollDue({ ...b, payslips: [slip({ month: "2026-12" })] }, "2027-01-03"), null);
});

test("صافي الربح: السحب والإضافة والتحويل والتصحيح لا تغيّره", () => {
  const b = books({
    payments: [pay()],
    expenses: [exp()],
    payslips: [slip()],
    moves: [move(), move({ id: "m2", kind: "draw", amount: 1500 }), move({ id: "m3", kind: "deposit", amount: 300 }), move({ id: "m4", kind: "transfer", amount: 800, method: "bank", to_method: "cash" }), move({ id: "m5", kind: "adjust", amount: -50 })],
  });
  const t = totals(b, dec);
  assert.deepEqual([t.clients, t.other, t.income, t.expenses, t.salaries, t.costs, t.profit, t.draws, t.deposits], [10000, 500, 10500, 2000, 6000, 8000, 2500, 1500, 300]);
});

test("الخزنة: كل حركة في مكانها، والتحويل لا يغيّر الإجمالي", () => {
  const b = books({
    payments: [pay()],
    expenses: [exp()],
    payslips: [slip()],
    entries: [entry({ kind: "bonus" })],
    moves: [move(), move({ id: "m2", kind: "draw", amount: 1500, method: "instapay" }), move({ id: "m4", kind: "transfer", amount: 800, method: "instapay", to_method: "cash" }), move({ id: "m5", kind: "adjust", amount: 9000 })],
  });
  const r = balances(b);
  assert.deepEqual(r, { cash: 500 + 800 + 9000 - 6000, vodafone: 0, instapay: 10000 - 1500 - 800, bank: -2000 });
  assert.equal(balancesReady(b.moves), true);
  assert.equal(balancesReady([move()]), false);
  // المكافأة ليست حركة مال مستقلة، والتصحيح بصفر لا يظهر
  const rows = journal({ ...b, moves: [...b.moves, move({ id: "m6", kind: "adjust", amount: 0 })] }, () => "عميل");
  assert.ok(!rows.some((x) => x.id === "e1" || x.id === "m6"));
  assert.equal(rows[0].kind, "payment");
  assert.deepEqual(bookMonths(b, "2027-01-02"), ["2027-01", "2026-12"]);
});

test("الكسور لا تتراكم", () => {
  const b = books({ payments: Array.from({ length: 30 }, (_, i) => pay({ id: `y${i}`, amount: 0.1 })) });
  assert.equal(totals(b, () => true).clients, 3);
  assert.equal(balances(b).instapay, 3);
  assert.equal(netOf({ base: 100.1, bonus: 0.2, deduction: 0.1, advance: 0.2 }), 100);
});

test("التحقق: أرقام عربية، ورفض ما لا يصح", () => {
  const ok = staffSchema.safeParse({ name: "موظف", salary: "٦٬٥٠٠", started_on: "2026-12-01", member_id: "", title: "" });
  assert.ok(ok.success);
  assert.equal(ok.data.salary, 6500);
  assert.ok(!staffSchema.safeParse({ name: "", salary: "5", started_on: "2026-12-01" }).success);
  const id = "11111111-1111-4111-8111-111111111111";
  assert.ok(!entrySchema.safeParse({ staff_id: id, kind: "advance", amount: "0", month: "2026-12", on_date: "2026-12-01", method: "cash" }).success);
  assert.ok(!payslipSchema.safeParse({ staff_id: id, month: "2026-12", base: "100", bonus: "", deduction: "150", advance: "", method: "cash", paid_at: "2026-01-31" }).success, "صافٍ بالسالب");
  assert.ok(!payslipSchema.safeParse({ staff_id: id, month: "2026-13", base: "100", method: "cash", paid_at: "2026-12-31" }).success, "شهر غير موجود");
  assert.ok(!moveSchema.safeParse({ kind: "transfer", amount: "10", method: "cash", to_method: "cash", moved_at: "2026-01-01" }).success, "تحويل إلى المكان نفسه");
  const m = moveSchema.safeParse({ kind: "draw", amount: "10", method: "cash", to_method: "bank", moved_at: "2026-01-01", title: "" });
  assert.equal(m.success && m.data.to_method, null);
  assert.ok(!moveSchema.safeParse({ kind: "adjust", amount: "10", method: "cash", moved_at: "2026-01-01" }).success, "التصحيح من نموذجه فقط");
  const future = { title: "نت", amount: "50", spent_at: "2999-01-01", category: "", method: "cash" };
  assert.ok(!expenseSchema.safeParse(future).success, "مصروف مدفوع في المستقبل");
  assert.ok(expenseSchema.safeParse({ ...future, unpaid: "on" }).success, "فاتورة مؤجلة");
  const b = balancesSchema.safeParse({ cash: "", vodafone: "٠", instapay: "١٢٫٥", bank: "3,000" });
  assert.deepEqual(b.success && b.data, { cash: 0, vodafone: 0, instapay: 12.5, bank: 3000 });
  const e = expenseSchema.safeParse({ title: "نت", amount: "50", spent_at: "2026-12-01", category: "" });
  assert.ok(e.success && e.data.method === undefined, "قبل تشغيل ملف الحسابات لا يُرسل العمود");
});

test("النسخة الاحتياطية: المرتبات والسلف والخزنة تعود كما خرجت", async () => {
  type K = keyof typeof SHEETS;
  const sheet = (k: K, rows: (string | number)[][]) => tableSheet<(string | number)[]>(SHEETS[k].name, [`${SHEETS[k].name}: نسخة`, "x"], SHEETS[k].headers.map((header, i) => ({ header, value: (r: (string | number)[]) => r[i] ?? "" })), rows);
  const bytes = buildXlsx([
    sheet("expenses", [["2026-12-05", "إيجار", "", "شهري", 2000, "تحويل بنكي", ""], ["2027-01-10", "كهرباء", "", "", 300, "نقدًا", UNPAID]]),
    sheet("staff", [["موظف أ", "مصمم", 6000, "2026-10-01", ""], ["موظف ب", "", 4000, "2026-11-01", "متوقف"]]),
    sheet("payslips", [["موظف أ", "2026-11", 6000, 500, 0, 1000, "2026-12-01", "إنستاباي", ""], ["موظف أ", "2026-99", 1, 0, 0, 0, "2026-12-01", "", ""]]),
    sheet("entries", [["موظف أ", "سلفة", 1000, "2026-11", "2026-11-15", "نقدًا", "ظرف"], ["موظف أ", "كلام", 5, "2026-11", "2026-11-15", "", ""]]),
    sheet("moves", [["2026-12-02", "تصحيح الرصيد", -50, "نقدًا", "", ""], ["2026-12-03", "تحويل بين حساباتك", 800, "تحويل بنكي", "نقدًا", ""], ["2026-12-04", "تحويل بين حساباتك", 800, "نقدًا", "", ""]]),
  ]);
  const r = await parseBackup(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  assert.deepEqual(r.expenses.map((e) => [e.title, e.method, e.paid]), [["إيجار", "bank", true], ["كهرباء", "cash", false]]);
  assert.deepEqual(r.staff.map((s) => [s.name, s.salary, s.active]), [["موظف أ", 6000, true], ["موظف ب", 4000, false]]);
  assert.deepEqual(r.payslips, [{ staff: "موظف أ", month: "2026-11", base: 6000, bonus: 500, deduction: 0, advance: 1000, paid_at: "2026-12-01", method: "instapay", note: null }]);
  assert.deepEqual(r.entries, [{ staff: "موظف أ", kind: "advance", amount: 1000, month: "2026-11", on_date: "2026-11-15", method: "cash", note: "ظرف" }]);
  assert.deepEqual(r.moves.map((m) => [m.kind, m.amount, m.method, m.to_method]), [["adjust", -50, "cash", null], ["transfer", 800, "bank", "cash"]]);
});

test("تشابه أسماء الموظفين لا يخلط مرتباتهم في الملف", () => {
  assert.deepEqual([...staffLabels([{ id: "b", name: "محمد" }, { id: "a", name: "محمد" }])], [["a", "محمد"], ["b", "محمد (2)"]]);
});
