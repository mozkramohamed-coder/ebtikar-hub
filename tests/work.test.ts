import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanName, fileProblem, hasAmount, linkParts, MAX_FILE, normUrl } from "../lib/work.ts";
import { assignSchema, memberSchema, taskFormSchema, taskSchema } from "../lib/validation.ts";

test("ملفات التسليم: الأنواع الخطرة والحجم", () => {
  assert.equal(fileProblem({ name: "design.psd", size: 10 }), null);
  assert.match(fileProblem({ name: "x.PDF.EXE", size: 10 })!, /غير مسموح/);
  assert.match(fileProblem({ name: "v.mp4", size: MAX_FILE + 1 })!, /٥٠/);
  assert.match(fileProblem({ name: "a.pdf", size: 0 })!, /فارغ/);
});

test("اسم الملف: بلا مسارات ولا رموز تعكس اتجاهه", () => {
  assert.equal(cleanName("../../etc/a.pdf"), "..-..-etc-a.pdf");
  assert.equal(cleanName("invoice\u202Efdp.exe"), "invoicefdp.exe");
  assert.equal(cleanName("ملف نهائي.pdf"), "ملف نهائي.pdf");
  assert.equal(cleanName("\u0000"), "file");
});

test("رابط العمل: http و https فقط", () => {
  assert.equal(normUrl("drive.google.com/x"), "https://drive.google.com/x");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "كلام", "http://localhost", "https://a@b.com", ""]) assert.equal(normUrl(bad), null, bad);
});

test("الروابط داخل التعليمات لا تبتلع علامات الترقيم", () => {
  assert.deepEqual(linkParts("انظر https://a.com/b، ثم"), [{ text: "انظر " }, { text: "https://a.com/b", href: "https://a.com/b" }, { text: "،" }, { text: " ثم" }]);
  assert.deepEqual(linkParts("بلا روابط"), [{ text: "بلا روابط" }]);
});

test("الإسناد: يحافظ على الأسطر، وحقوله لا تدخل صف المهمة", () => {
  const a = assignSchema.parse({ assignee: "", brief: " سطر\r\nثانٍ ", show_client: "on" });
  assert.deepEqual(a, { assignee: null, brief: "سطر\nثانٍ", show_client: true });
  assert.equal(assignSchema.safeParse({ brief: "x".repeat(4001) }).success, false);
  const t = { title: "م", client_id: "11111111-1111-4111-8111-111111111111", type: "design", brief: "سر" };
  assert.ok(!("brief" in taskSchema.parse(t)));
  assert.equal(taskFormSchema.parse(t).brief, "سر");
  assert.equal(memberSchema.parse({ name: " أحمد  علي ", email: " A@B.com " }).email, "a@b.com");
});

test("hasAmount: يكشف المبالغ ولا يزعج في النص العادي", () => {
  for (const s of ["السعر ٥٠٠ ج", "1200 جنيه", "١٬٢٠٠ ج.م", "1,500 ج م", "EGP 300", "300 egp", "بسعر 700", "التكلفة: ٤٠٠", "ميزانية 5000", "$50", "50$", "٣ آلاف"]) assert.equal(hasAmount(s), true, s);
  for (const s of ["تصميم ٤ منشورات", "مقاس 1080 × 1350", "كتالوج ١٢ صفحة A4", "فيديو 30 ثانية", "تسليم 5 جاهز", "3 جداول", "خصم 20٪", "تصميم 7", "موعد 15 يناير", ""]) assert.equal(hasAmount(s), false, s);
});
