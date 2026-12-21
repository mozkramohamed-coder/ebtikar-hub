import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftMonths, validDate, validMonth } from "../lib/format";
import { pageLimit } from "../lib/page-limit";
import { count } from "../lib/plural";
import { dueSubscriptions, missingFixed } from "../lib/recurring";
import { parseParams, previousRange, resolveRange } from "../lib/reports";
import { matches } from "../lib/search";
import { waLink } from "../lib/whatsapp";
import type { Client, Expense, Package } from "../lib/types";

test("المعدود العربي", () => {
  assert.equal(count(1, "task"), "مهمة واحدة");
  assert.equal(count(2, "client"), "عميلان");
  assert.equal(count(3, "task"), "٣ مهام");
  assert.equal(count(11, "client"), "١١ عميلًا");
  assert.equal(count(100, "client"), "١٠٠ عميل");
  assert.equal(count(103, "payment"), "١٠٣ دفعات");
});

test("البحث يتجاهل الهمزات والتاء المربوطة والتشكيل وترتيب الكلمات", () => {
  assert.ok(matches("تصميم هويّة أحمد ٤", "احمد هويه"));
  assert.ok(matches("منشور ٤", "4"));
  assert.ok(!matches("تصميم شعار", "فيديو"));
});

test("التواريخ غير الموجودة مرفوضة، ونقل الشهر لا يتجاوز نهايته", () => {
  assert.ok(validDate("2028-02-29"));
  assert.ok(!validDate("2026-02-30"));
  assert.ok(!validMonth("2026-13"));
  assert.equal(shiftMonths("2026-03-31", -1), "2026-02-28");
  assert.equal(shiftMonths("2026-01-15", -1), "2025-12-15");
});

test("رابط التقرير: قيم غير صالحة لا تكسر الصفحة، والتاريخان المعكوسان يُصحَّحان", () => {
  assert.equal(parseParams({ period: "xyz" }).period, "this_month");
  assert.deepEqual([parseParams({ period: "custom", from: "2026-05-01", to: "2026-04-01" })].map((p) => [p.from, p.to]), [["2026-04-01", "2026-05-01"]]);
  assert.equal(parseParams({ period: "custom", from: "2026-02-31" }).from, undefined);
  assert.equal(parseParams({ client: "abc" }).type, "client");
});

test("المقارنة بالفترة السابقة عادلة: الأيام نفسها فقط", () => {
  const t = "2026-12-21";
  const pr = (p: Record<string, string>) => previousRange(parseParams(p), t);
  assert.deepEqual({ ...pr({ period: "this_month" }), note: 0 }, { from: "2026-11-01", to: "2026-11-21", note: 0 });
  assert.deepEqual({ ...pr({ period: "last_month" }), note: 0 }, { from: "2026-10-01", to: "2026-10-31", note: 0 });
  assert.deepEqual({ ...pr({ period: "this_year" }), note: 0 }, { from: "2025-01-01", to: "2025-12-21", note: 0 });
  assert.deepEqual({ ...pr({ period: "custom", from: "2026-12-11", to: "2026-12-20" }), note: 0 }, { from: "2026-12-01", to: "2026-12-10", note: 0 });
  assert.equal(pr({ period: "all" }), null);
  assert.equal(previousRange(parseParams({ period: "custom", from: "2027-01-01", to: "2027-01-05" }), t), null);
  assert.equal(resolveRange(parseParams({ period: "last_3" }), t).from, "2026-10-01");
});

test("الاشتراكات والمصروفات الثابتة المتبقية هذا الشهر", () => {
  const c = (id: string, o: Partial<Client> = {}) => ({ id, name: id, billing_type: "monthly", monthly_fee: 100, archived: false, ...o }) as Client;
  const k = (client_id: string, created_at: string) => ({ client_id, created_at }) as Package;
  const due = dueSubscriptions([c("a"), c("b"), c("x", { archived: true }), c("p", { billing_type: "project" as Client["billing_type"] })], [k("a", "2026-12-02T10:00:00Z"), k("b", "2026-11-02T10:00:00Z")], "2026-12-21");
  assert.deepEqual(due.map((x) => x.id), ["b"]);

  const e = (title: string, spent_at: string, monthly = true) => ({ title, spent_at, monthly, amount: 5, category: "" }) as Expense;
  const miss = missingFixed([e("إنترنت", "2027-01-31"), e("إيجار", "2027-01-05"), e("ايجار", "2027-02-01"), e("قهوة", "2027-01-05", false)], "2027-02-28");
  assert.deepEqual(miss.map((x) => [x.title, x.spent_at]), [["إنترنت", "2027-02-28"]]);
});

test("حد القائمة ورابط واتساب", () => {
  assert.equal(pageLimit("abc"), 50);
  assert.ok(pageLimit("999999999") <= 100000);
  assert.match(waLink("01001234567", "أ&ب"), /wa\.me\/201001234567\?text=/);
  assert.ok(!waLink("01001234567", "أ&ب").includes("&ب"));
});
