import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { imageType, logoBox, logoUrl } from "../lib/logo.ts";
import { isPayDay } from "../lib/recurring.ts";
import { hasStrategy } from "../lib/strategy.ts";
import { realVisit } from "../lib/share.ts";
import { clientSchema, memberEditSchema, requestSchema } from "../lib/validation.ts";

const sql = (f: string) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8").trimEnd();

test("ملف التحديث الواحد يطابق الملفات الثلاثة، والمخطط الكامل يضم آخرها", () => {
  const all = sql("update.sql");
  for (const f of ["003_fix_save.sql", "004_team.sql", "005_clients_strategy.sql", "006_accounting.sql"]) assert.ok(all.includes(sql(`migrations/${f}`)), f);
  assert.ok(sql("schema.sql").endsWith(sql("migrations/006_accounting.sql")));
});

test("الشعار: النوع من محتوى الملف لا من اسمه", () => {
  const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  assert.equal(imageType(bytes("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(imageType(bytes("\x89PNG\r\n\x1a\n")), "png");
  assert.equal(imageType(bytes("<svg onload=alert(1)>")), null);
  assert.equal(imageType(new Uint8Array()), null);
  assert.equal(logoUrl(null), null);
});

test("يوم الدفع: يوم ٣١ في شهر أقصر هو آخر يوم فيه", () => {
  assert.equal(isPayDay(5, "2027-01-05"), true);
  assert.equal(isPayDay(5, "2027-01-06"), false);
  assert.equal(isPayDay(31, "2027-02-28"), true);
  assert.equal(isPayDay(31, "2028-02-28"), false);
  assert.equal(isPayDay(31, "2028-02-29"), true);
  assert.equal(isPayDay(null, "2027-01-05"), false);
});

test("تفاصيل العميل: الفارغ null، والبريد والرابط ويوم الدفع يُتحقق منها", () => {
  const base = { name: "عميل", billing_type: "piece" };
  const r = clientSchema.parse({ ...base, kind: "company", pay_day: "٥", email: " A@B.com ", website: "example.com", about: "سطر\r\nثانٍ" });
  assert.deepEqual([r.kind, r.pay_day, r.email, r.website, r.about], ["company", 5, "a@b.com", "https://example.com/", "سطر\nثانٍ"]);
  const e = clientSchema.parse(base);
  assert.deepEqual([e.kind, e.pay_day, e.email, e.website, e.about], [null, null, null, null, null]);
  for (const bad of [{ pay_day: "32" }, { pay_day: "0" }, { email: "x" }, { website: "javascript:alert(1)" }]) assert.equal(clientSchema.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad));
});

test("طلب الموظف: الإجازة تحتاج تاريخًا، ولا طلبات مالية", () => {
  const ok = (v: object) => requestSchema.safeParse({ details: "سبب", ...v }).success;
  assert.equal(ok({ type: "leave" }), false);
  assert.equal(ok({ type: "leave", date_from: "2027-01-10" }), true);
  assert.equal(ok({ type: "leave", date_from: "2027-01-10", date_to: "2027-01-09" }), false);
  assert.equal(ok({ type: "deadline" }), true);
  for (const type of ["advance", "tools"]) assert.equal(ok({ type, amount: "٥٠٠" }), false, type);
  assert.equal(ok({ type: "other" }), true);
  assert.equal(ok({ type: "constructor" }), false);
  assert.equal(requestSchema.safeParse({ type: "other", details: "  " }).success, false);
});

test("الوصف الوظيفي يحافظ على أسطره", () => {
  const m = memberEditSchema.parse({ name: "س", title: " مصمم ", job_description: "- أ\r\n- ب" });
  assert.deepEqual([m.title, m.job_description], ["مصمم", "- أ\n- ب"]);
});

test("صفحة العميل: معاينة واتساب وفتح صاحب النشاط ليسا فتحًا من العميل", () => {
  assert.equal(realVisit("Mozilla/5.0 (iPhone)", []), true);
  assert.equal(realVisit("WhatsApp/2.23", []), false);
  assert.equal(realVisit("Mozilla/5.0", ["sb-x-auth-token"]), false);
  assert.equal(realVisit(null, []), false);
  assert.equal(hasStrategy({ sections: [], files: [] }), false);
});

test("الشعار: الهامش الشفاف أو الأبيض يُقص، والشعار الأبيض توضع خلفه خلفية", () => {
  const img = (w: number, h: number, f: (x: number, y: number) => number[]) => new Uint8ClampedArray(Array.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w))).flat());
  const mark = (x: number, y: number) => x >= 3 && x <= 6 && y >= 2 && y <= 3;
  const none = [0, 0, 0, 0], white = [255, 255, 255, 255], red = [200, 0, 0, 255];
  assert.deepEqual(logoBox(img(10, 8, (x, y) => (mark(x, y) ? red : none)), 10, 8), { white: false, box: { x: 3, y: 2, w: 4, h: 2 } });
  assert.deepEqual(logoBox(img(10, 8, (x, y) => (mark(x, y) ? red : white)), 10, 8).box, { x: 3, y: 2, w: 4, h: 2 });
  assert.equal(logoBox(img(10, 8, (x, y) => (mark(x, y) ? white : none)), 10, 8).white, true);
  assert.deepEqual(logoBox(img(4, 4, () => white), 4, 4), { white: false, box: { x: 0, y: 0, w: 4, h: 4 } });
});
