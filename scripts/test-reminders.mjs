import assert from "node:assert/strict";

// Account reminders: checklist items with a day.
const { parseChecklists, dueReminders, dayOfInput, dateOfDay, isDone } = await import("../src/features/accounts/checklist.ts");

assert.equal(dayOfInput("2026-12-03"), 20261203);
assert.equal(dayOfInput(""), null);
assert.equal(dayOfInput("12/03/2026"), null);
assert.equal(dateOfDay(20261203).getDate(), 3);
assert.equal(dateOfDay(20261203).getMonth(), 11);

const lists = parseChecklists({
  "1": [
    { id: "a", text: "Premium ends", daily: true, done: 0, due: 20261201 },
    { id: "b", text: "Later", daily: false, done: 0, due: 20261225 },
    { id: "c", text: "Ticked", daily: false, done: 1, due: 20261120 },
    { id: "d", text: "Plain", daily: true, done: 0 },
    { id: "e", text: "Bad day", daily: false, done: 0, due: 99 },
  ],
  "2": [{ id: "f", text: "Earliest", daily: false, done: 0, due: 20261110 }],
});
assert.equal(lists["1"][0].daily, false, "a reminder is never daily");
assert.equal(lists["1"][4].due, undefined, "a nonsense day is dropped");
assert.ok(!isDone(lists["1"][0], 20261202));
const due = dueReminders(lists, 20261202);
assert.deepEqual(due.map((d) => [d.accountId, d.item.id]), [[2, "f"], [1, "a"]]);
assert.deepEqual(dueReminders(lists, 20261101), []);
console.log("reminders ok");
