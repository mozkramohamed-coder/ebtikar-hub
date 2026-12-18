import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBackup, SHEETS } from "../lib/backup.ts";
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
