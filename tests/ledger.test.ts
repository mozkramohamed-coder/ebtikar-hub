import { test } from "node:test";
import assert from "node:assert/strict";
import { clientLedger, PKG_PREFIX } from "../lib/balance.ts";
import type { Package, Payment, Task } from "../lib/types.ts";

const task = (id: string, price: number, created: string, package_id: string | null = null) =>
  ({ id, client_id: "c", package_id, title: id, type: "design", status: "todo", price, hours: 0, due_date: null, notes: null, created_at: created, completed_at: null }) as Task;
const pay = (amount: number, created: string, task_id: string | null = null, package_id: string | null = null) =>
  ({ id: created, client_id: "c", task_id, package_id, amount, method: "cash", paid_at: created.slice(0, 10), note: null, created_at: created }) as Payment;
const pkg = (id: string, price: number, created: string) => ({ id, client_id: "c", name: id, price, status: "active", created_at: created, completed_at: null }) as Package;

test("الدفعة العامة تُوزَّع على الأقدم أولًا", () => {
  const l = clientLedger([task("b", 300, "2026-02-01"), task("a", 500, "2026-01-01")], [pay(600, "2026-03-01")], []);
  assert.equal(l.taskPaid.get("a"), 500);
  assert.equal(l.taskPaid.get("b"), 100);
  assert.equal(l.remaining, 200);
  assert.equal(l.advance, 0);
});

test("الدفعة المربوطة ببند تُخصم منه أولًا، والزائد للرصيد العام", () => {
  const l = clientLedger([task("a", 500, "2026-01-01"), task("b", 300, "2026-02-01")], [pay(400, "2026-03-01", "b")], []);
  assert.equal(l.taskPaid.get("b"), 300);
  assert.equal(l.taskPaid.get("a"), 100); // الزائد (١٠٠) ذهب لأقدم بند
  assert.equal(l.remaining, 400);
});

test("الزيادة عن كل البنود تصبح رصيدًا مقدمًا", () => {
  const l = clientLedger([task("a", 100, "2026-01-01")], [pay(250, "2026-01-02")], []);
  assert.equal(l.remaining, 0);
  assert.equal(l.advance, 150);
  assert.equal(l.balance, -150);
});

test("الباقة بند واحد، ومهامها لا تُحسب بسعرها", () => {
  const l = clientLedger([task("t1", 999, "2026-01-02", "p"), task("x", 200, "2026-01-03")], [pay(1000, "2026-01-05", null, "p")], [pkg("p", 1500, "2026-01-01")]);
  assert.equal(l.total, 1700);
  assert.equal(l.taskPaid.get(`${PKG_PREFIX}p`), 1000);
  assert.equal(l.taskRemaining.get(`${PKG_PREFIX}p`), 500);
  assert.equal(l.remaining, 700);
  assert.equal(l.taskPaid.has("t1"), false);
});

test("الكسور تُقرَّب لقرشين بلا أخطاء فاصلة عائمة", () => {
  const l = clientLedger([task("a", 0.3, "2026-01-01")], [pay(0.1, "2026-01-02"), pay(0.2, "2026-01-03")], []);
  assert.equal(l.remaining, 0);
  assert.equal(l.paid, 0.3);
});
