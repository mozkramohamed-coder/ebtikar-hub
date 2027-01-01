import assert from "node:assert/strict";
import { test } from "node:test";
import { clientGroups, dayGroups } from "../lib/task-groups";
import type { Task } from "../lib/types";

let n = 0;
const t = (o: Partial<Task>): Task => ({ id: `t${++n}`, client_id: "a", package_id: null, title: `مهمة ${n}`, type: "design", status: "todo", price: 0, hours: 0, due_date: null, notes: null, created_at: "2027-01-01", completed_at: null, ...o });
const who = { member_id: "m", name: "موظف", brief: null, show_client: false };

test("dayGroups: كل مهمة في مجموعة واحدة بالترتيب الصحيح", () => {
  const list = [t({}), t({ due_date: "2026-12-30" }), t({ due_date: "2027-01-01" }), t({ due_date: "2027-01-02" }), t({ due_date: "2027-01-07" }), t({ due_date: "2027-01-08" }), t({ status: "review", assignment: who, due_date: "2026-12-01" }), t({ status: "review", due_date: "2027-01-01" })];
  const g = dayGroups(list, "2027-01-01");
  assert.deepEqual(g.map((x) => [x.key, x.items.length]), [["review", 1], ["overdue", 1], ["2027-01-01", 2], ["2027-01-02", 1], ["week", 1], ["later", 1], ["none", 1]]);
  assert.equal(g.reduce((s, x) => s + x.items.length, 0), list.length);
  assert.deepEqual(dayGroups([], "2027-01-01"), []);
});

test("clientGroups: الأكثر مهامًا أولًا، وما بدأ العمل عليه قبل غيره", () => {
  const g = clientGroups([t({ client_id: "a" }), t({ client_id: "b", title: "تصميم 10" }), t({ client_id: "b", title: "تصميم 2" }), t({ client_id: "b", title: "ي", status: "doing" })]);
  assert.deepEqual(g.map((x) => x.key), ["b", "a"]);
  assert.deepEqual(g[0].items.map((x) => x.title), ["ي", "تصميم 2", "تصميم 10"]);
});
