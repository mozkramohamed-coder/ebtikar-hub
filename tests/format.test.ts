import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, cairoToIso, monthEnd, toCairoDate } from "../lib/format.ts";
import { safeNext } from "../lib/safe-next.ts";

test("حساب الأيام والأشهر", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(monthEnd("2028-02"), "2028-02-29");
});

test("توقيت القاهرة (شتوي وصيفي)", () => {
  assert.equal(cairoToIso("2026-01-15", "10:00"), "2026-01-15T08:00:00.000Z");
  assert.equal(cairoToIso("2026-07-15", "10:00"), "2026-07-15T07:00:00.000Z");
  assert.equal(toCairoDate("2026-01-15T22:30:00.000Z"), "2026-01-16");
});

test("روابط التحويل بعد الدخول داخلية فقط", () => {
  assert.equal(safeNext("/tasks?x=1"), "/tasks?x=1");
  assert.equal(safeNext("//evil.com"), "/");
  assert.equal(safeNext("https://evil.com"), "/");
  assert.equal(safeNext("/\\evil.com"), "/");
});
