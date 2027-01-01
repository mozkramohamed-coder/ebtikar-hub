import { test } from "node:test";
import assert from "node:assert/strict";
import { pairTasks, parseBackup, SHEETS } from "../lib/backup.ts";
import { buildXlsx, tableSheet } from "../lib/xlsx.ts";

const col = (k: keyof typeof SHEETS, i: number, value: (r: string[]) => string | number, kind?: "money" | "date") => ({ header: SHEETS[k].headers[i] as string, value, kind });

test("ملف التصدير يُعاد استيراده كما هو (بيانات وهمية)", async () => {
  const sheets = [
    tableSheet(SHEETS.clients.name, "x", [col("clients", 0, (r) => r[0]), col("clients", 1, (r) => r[1]), col("clients", 2, () => ""), col("clients", 3, (r) => r[2])], [
      ["عميل تجريبي", "01000000000", "شهري"],
      ["عميل ثانٍ", "", ""],
    ]),
    tableSheet(SHEETS.tasks.name, "x", [
      col("tasks", 0, () => "2026-11-02", "date"),
      col("tasks", 1, () => "عميل تجريبي"),
      col("tasks", 2, () => "تصميم شعار"),
      col("tasks", 3, () => "تصميم"),
      col("tasks", 4, () => "تم التسليم"),
      col("tasks", 5, () => 3),
      { ...col("tasks", 6, () => 1500, "money"), sum: true },
    ], [[""]]),
    tableSheet(SHEETS.payments.name, "x", [
      col("payments", 0, () => "2026-11-05", "date"),
      col("payments", 1, () => "عميل تجريبي"),
      col("payments", 2, () => "إنستاباي"),
      { ...col("payments", 3, () => 700, "money"), sum: true },
    ], [[""]]),
    tableSheet(SHEETS.appointments.name, "x", [col("appointments", 0, () => "2026-12-20 14:30"), col("appointments", 1, () => ""), col("appointments", 2, () => "اجتماع")], [[""]]),
  ];
  const bytes = buildXlsx(sheets);
  const r = await parseBackup(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  assert.equal(r.clients.length, 2);
  assert.equal(r.clients[0].monthly, true);
  assert.equal(r.clients[0].phone, "01000000000");
  assert.deepEqual(r.tasks, [{ date: "2026-11-02", client: "عميل تجريبي", title: "تصميم شعار", type: "design", status: "done", hours: 3, price: 1500 }]);
  assert.equal(r.payments[0].method, "instapay");
  assert.equal(r.payments[0].amount, 700);
  assert.equal(r.appointments[0].at, "2026-12-20 14:30");
});

test("تفاصيل العميل والاستراتيجية تُقرأ بأسماء الأعمدة، والملف القديم بدونها يعمل", async () => {
  const h = SHEETS.clients.headers;
  const read = async (sheets: Parameters<typeof buildXlsx>[0]) => {
    const b = buildXlsx(sheets);
    return parseBackup(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  };
  const r = await read([
    tableSheet(SHEETS.clients.name, "x", h.map((header, i) => ({ header, value: (row: string[]) => row[i] })), [["عميل تجريبي", "", "", "", "", "شركة", "31", "منى", "M@x.com", "x.com", "العنوان", "نبذة"]]),
    tableSheet(SHEETS.strategies.name, "x", SHEETS.strategies.headers.map((header, i) => ({ header, value: (row: string[]) => row[i] })), [["عميل تجريبي", "الأهداف", "سطر\nثانٍ"], ["عميل تجريبي", "", "بلا عنوان"]]),
  ]);
  assert.deepEqual(r.clients[0].extra, { kind: "company", pay_day: 31, contact_name: "منى", email: "m@x.com", website: "https://x.com/", address: "العنوان", about: "نبذة" });
  assert.deepEqual([...r.strategies], [["عميل تجريبي", [{ title: "الأهداف", body: "سطر\nثانٍ" }]]]);
  // ترتيب مختلف وأسماء قديمة
  const old = await read([tableSheet(SHEETS.clients.name, "x", ["الاسم", "الهاتف", "المجال", "شهري", "ملاحظات", "معاد الدفع", "النوع"].map((header, i) => ({ header, value: (row: string[]) => row[i] })), [["أ", "", "", "", "", "يوم ٥", "شخص"], ["ب", "", "", "", "", "99", ""]])]);
  assert.deepEqual(old.clients.map((c) => c.extra), [{ kind: "person", pay_day: 5 }, {}]);
});

test("تحديث المهام المكررة: كل مهمة تُستخدم مرة، والمتطابقة أولًا", () => {
  const db = [{ id: "1", status: "todo", price: "100" }, { id: "2", status: "done", price: "100" }];
  const pair = (rows: { status: string; price: number }[]) => pairTasks(rows, db, () => "k", () => ["k"]).map(([r, t]) => `${r.status}:${t.id}`);
  assert.deepEqual(pair([{ status: "done", price: 100 }, { status: "todo", price: 100 }]), ["done:2", "todo:1"]);
  assert.deepEqual(pair([{ status: "done", price: 100 }, { status: "done", price: 100 }]), ["done:2", "done:1"]);
  assert.equal(pair([{ status: "done", price: 100 }, { status: "done", price: 100 }, { status: "done", price: 100 }]).length, 2);
});
