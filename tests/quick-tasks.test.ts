import { test } from "node:test";
import assert from "node:assert/strict";
import { Bulk, guessType, memberKey, notesOf, parseDay, rowErrors, similar, type BulkOpts } from "../lib/quick-tasks.ts";

const [c1, c2, c3, k1] = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const today = "2026-12-22"; // ثلاثاء
const o: BulkOpts = {
  clients: [{ id: c1, name: "متجر ورد" }, { id: c2, name: "مكتب الأفق" }, { id: c3, name: "Blue Agency" }],
  packages: [{ id: k1, name: "باقة السوشيال", client_id: c1 }],
  types: ["design", "photo", "video", "web", "other", "هدايا مطبوعة"],
  today,
};
const one = (t: string) => {
  const r = new Bulk(o).text(t);
  assert.equal(r.length, 1, t);
  return r[0];
};
const pick = (t: string) => {
  const r = one(t);
  return [r.title, r.client_id || `new:${r.client}`, r.type, r.price, r.due_date];
};

test("التواريخ المكتوبة بالكلام والأرقام", () => {
  const cases: [string, string | null][] = [
    ["اليوم", today], ["غدًا", "2026-12-23"], ["بكرة", "2026-12-23"], ["بعد غد", "2026-12-24"], ["الخميس", "2026-12-24"], ["يوم الخميس القادم", "2026-12-24"],
    ["الثلاثاء", "2026-12-29"], ["بعد ٣ أيام", "2026-12-25"], ["بعد أسبوع", "2026-12-29"], ["بعد أسبوعين", "2027-01-05"], ["بعد شهر", "2027-01-22"], ["نهاية الشهر", "2026-12-31"],
    ["25/12", "2026-12-25"], ["٢٥/١٢/٢٠٢٦", "2026-12-25"], ["5/1", "2027-01-05"], ["20/12", "2026-12-20"], ["25/12/26", "2026-12-25"], ["2026-12-25", "2026-12-25"], ["25 ديسمبر", "2026-12-25"], ["٢ يناير ٢٠٢٧", "2027-01-02"],
    ["الجمعة 25/12", "2026-12-25"], ["32/12", null], ["30/2/2027", null], ["كلام", null], ["", null], ["2500", null], ["constructor", null],
  ];
  for (const [s, want] of cases) assert.equal(parseDay(s, today), want, s);
});

test("سطر بفواصل بأي ترتيب", () => {
  assert.deepEqual(pick("تصميم شعار | متجر ورد | 2500 | غدًا"), ["تصميم شعار", c1, "design", "2500", "2026-12-23"]);
  assert.deepEqual(pick("تصميم شعار | غدًا | ٢٬٥٠٠ ج.م | مواقع | متجر وَرد"), ["تصميم شعار", c1, "web", "2500", "2026-12-23"]);
  assert.deepEqual(pick("1. تقرير سنوي / مكتب الافق / 900"), ["تقرير سنوي", c2, "other", "900", ""]);
  const r = one("جلسة تصوير | شركة لا نعرفها | 3 ساعات | قيد التنفيذ | في الاستوديو");
  assert.deepEqual([r.client, r.client_id, r.hours, r.status, r.notes, r.type], ["شركة لا نعرفها", "", "3", "doing", "في الاستوديو", "photo"]);
});

test("سطر واحد بعلامتي @ و#", () => {
  assert.deepEqual(pick("مونتاج فيديو @مكتب الأفق #مونتاج 1500 الخميس"), ["مونتاج فيديو", c2, "video", "1500", "2026-12-24"]);
  assert.deepEqual(pick("كروت شكر #هدايا مطبوعة @blue agency 800 جنيه بعد ٣ أيام"), ["كروت شكر", c3, "هدايا مطبوعة", "800", "2026-12-25"]);
  assert.deepEqual(pick("تصميم بنر @شركة النجم الجديدة 700 غدًا"), ["تصميم بنر", "new:شركة النجم الجديدة", "design", "700", "2026-12-23"]);
});

test("السطر العام يسري على ما بعده ويمكن تجاوزه", () => {
  const r = new Bulk(o).text("العميل: متجر ورد | الموعد: الخميس\n- تصميم ٤ منشورات 2500\n- تصوير منتجات | 3000 | 30/12\n\n- مونتاج | مكتب الأفق\nالعميل: مكتب الأفق\nالموعد:\nموقع الشركة 12000ج");
  assert.deepEqual(r.map((x) => [x.line, x.title, x.client_id, x.price, x.due_date]), [
    [2, "تصميم ٤ منشورات", c1, "2500", "2026-12-24"],
    [3, "تصوير منتجات", c1, "3000", "2026-12-30"],
    [5, "مونتاج", c2, "", "2026-12-24"],
    [8, "موقع الشركة", c2, "12000", ""],
  ]);
});

test("لا يُقتطع من العنوان ما ليس سعرًا أو موعدًا", () => {
  const t = (s: string) => new Bulk(o).text(`العميل: متجر ورد\n${s}`)[0];
  assert.equal(t("تصميم ٤ منشورات").title, "تصميم ٤ منشورات");
  assert.equal(t("خطة 2027").title, "خطة 2027");
  assert.equal(t("تقرير شهر 12").title, "تقرير شهر 12");
  assert.equal(t("نسخة 1,2").title, "نسخة 1,2");
  assert.equal(t("غدًا").title, "غدًا");
  assert.equal(t("موديل 500 |").price, "");
});

test("الأخطاء تظهر على الحقل الصحيح", () => {
  const e = (s: string) => Object.keys(rowErrors(one(s)));
  assert.deepEqual(e("تصميم شعار | متجر ورد | 2500"), []);
  assert.deepEqual(e("تصميم شعار"), ["client_id"]);
  assert.deepEqual(e("تصميم شعار | متجر ورد | 32/12"), ["due_date"]);
  assert.deepEqual(e("تصميم شعار | متجر ورد | السعر: كثير"), ["price"]);
  assert.deepEqual(e("تصميم شعار | متجر ورد | الباقة: غير موجودة"), ["package_id"]);
  assert.deepEqual(e("تصميم شعار | متجر ورد | الباقة: باقة السوشيال | 900"), []);
});

test("جدول إكسل: ترتيب الأعمدة حر وصف الإجمالي يُتجاهل", () => {
  const b = new Bulk(o);
  const r = b.table([
    ["المهام"], [],
    ["العميل *", "المهمة *", "السعر (ج.م)", "الموعد النهائي", "الحالة", "عمود آخر", "الساعات"],
    ["متجر ورد", "تصميم شعار", "2500", "2026-12-30", "قيد المراجعة", "x", "4"],
    ["", "", "", "", "", "", ""],
    ["عميل حديث", "تصوير", "", "كلام", "", "", ""],
    ["الإجمالي (2)", "", "2500", "", "", "", ""],
  ])!;
  assert.deepEqual(r.map((x) => [x.line, x.title, x.client_id, x.price, x.due_date, x.status, x.hours]), [
    [4, "تصميم شعار", c1, "2500", "2026-12-30", "review", "4"],
    [6, "تصوير", "", "", "", "todo", ""],
  ]);
  assert.ok(r[1].issues.due_date);
  assert.equal(b.table([["اسم", "رقم"], ["أ", "1"]]), null);
  assert.equal(b.text("المهمة\tالعميل\tالسعر\nتصميم\tمتجر ورد\t100")[0].price, "100");
});

test("اقتراح العميل القريب واختياره", () => {
  assert.equal(similar("متجر ورود", o.clients)?.id, c1);
  assert.equal(similar("ورد", o.clients)?.id, c1);
  assert.equal(similar("شركة النجم", o.clients), null);
  assert.equal(new Bulk(o, { "متجر ورود": c1 }).text("شعار @متجر ورود 300")[0].client_id, c1);
  assert.equal(guessType("ريلز لشهر يناير"), "video");
});

const [m1, m2, m3, m4] = [5, 6, 7, 8].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const withTeam: BulkOpts = { ...o, team: [{ id: m1, name: "أحمد علي" }, { id: m2, name: "منى" }, { id: m3, name: "سالم", hidden: true }, { id: m4, name: "منى" }] };

test("قالب العميل: اسمه فوق العناوين، ولكل مهمة موظفها وتعليماتها", () => {
  const head = ["المهمة *", "الموظف", "تعليمات للموظف", "الموعد النهائي", "السعر", "ملاحظات خاصة"];
  const rows = [["العميل", "متجر ورد", "", ""], head, ["تصميم بوستر", "احمد علي", "مقاس A3\nبالعربية", "25/12", "500", "سر"], ["مونتاج", "", "تفاصيل", "", "", "ملاحظة"], ["تصوير", "أنا"]];
  const r = new Bulk(withTeam).table(rows)!;
  assert.deepEqual(r.map((x) => [x.line, x.client_id, x.assignee, x.member]), [[3, c1, m1, "أحمد علي"], [4, c1, "", ""], [5, c1, "", ""]]);
  assert.equal(r[0].brief, "مقاس A3\nبالعربية");
  assert.equal(r[0].notes, "سر");
  assert.ok(r.every((x) => !Object.keys(rowErrors(x)).length));
  assert.equal(notesOf(r[0]), "سر"); // التعليمات تذهب للموظف وحدها
  assert.equal(notesOf(r[1]), "ملاحظة\nتفاصيل"); // بلا موظف لا تضيع
});

test("عميل الملف: المعرّف ثم الاسم ثم الصفحة، وخانة الصف تسبقها", () => {
  const body = [["المهمة", "الموظف"], ["شعار", ""]];
  const t = (rows: string[][], from?: { file?: string; page?: string }) => new Bulk(withTeam).table(rows, from)![0];
  assert.equal(t([["العميل", "اسم قديم"], ...body], { file: c2, page: c1 }).client, "مكتب الأفق"); // تغيّر اسم العميل بعد التنزيل
  assert.equal(t([["العميل", "متجر ورد"], ...body], { file: "محذوف", page: c2 }).client_id, c1);
  assert.equal(t(body, { page: c2 }).client_id, c2);
  assert.equal(rowErrors(t(body)).client_id, "اكتب اسم العميل");
  assert.equal(t([["المهمة", "العميل"], ["شعار", "Blue Agency"]], { file: c2, page: c1 }).client_id, c3);
});

test("الموظف لا يُخمَّن: غير المعروف والموقوف والمكرر تحتاج قرارًا", () => {
  const issue = (name: string, alias = {}) => new Bulk(withTeam, alias).table([["المهمة", "العميل", "الموظف"], ["شعار", "متجر ورد", name]])![0];
  assert.match(rowErrors(issue("أحمد")).assignee, /لا يوجد موظف/);
  assert.match(rowErrors(issue("سالم")).assignee, /موقوف/);
  assert.match(rowErrors(issue("منى")).assignee, /أكثر من موظف/);
  assert.equal(issue("أحمد", { [memberKey("أحمد")]: m1 }).assignee, m1);
  assert.equal(similar("أحمد", withTeam.team!)?.id, m1);
});

test("الموظف في النص: بين الفواصل أو في سطر عام", () => {
  const r = new Bulk(withTeam).text("العميل: متجر ورد\nالموظف: أحمد علي\n- شعار | 500\nتصميم | مكتب الأفق | أحمد علي | غدًا\nالموظف: أنا\n- تقرير");
  assert.deepEqual(r.map((x) => [x.title, x.client_id, x.assignee]), [["شعار", c1, m1], ["تصميم", c2, m1], ["تقرير", c1, ""]]);
});
