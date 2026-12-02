import assert from "node:assert/strict";

// Stats › Rhythm: the heatmap grid and the records.
const { grid, records } = await import("../src/features/stats/rhythm.ts");

const g = grid([
  { weekday: 1, hour: 20, ms: 100 },
  { weekday: 0, hour: 3, ms: 50 },
  { weekday: 1, hour: 20, ms: 25 },
  { weekday: 9, hour: 1, ms: 999 },
]);
assert.equal(g.rows.length, 7);
assert.equal(g.rows[0][20], 125, "Monday is the first row");
assert.equal(g.rows[6][3], 50, "Sunday is the last row");
assert.equal(g.max, 125, "bad cells ignored");

const days = [
  { day: 20261126, ms: 3_000 },
  { day: 20261127, ms: 1_000 },
  { day: 20261127, ms: 4_000 },
  { day: 20261201, ms: 500 },
];
const r = records(days, [{ day: 20261120, clients: 6 }, { day: 20261128, clients: 9 }, { day: 20261129, clients: 9 }], [
  { weekday: 1, hour: 21, ms: 10 },
  { weekday: 2, hour: 21, ms: 10 },
  { weekday: 3, hour: 9, ms: 15 },
]);
assert.deepEqual(r.bestDay, { day: 20261127, ms: 5_000 });
assert.deepEqual(r.bestWeek, { from: 20261125, ms: 8_500 }, "7 days ending 1 Dec, across the month's end");
assert.deepEqual(r.mostClients, { day: 20261128, clients: 9 }, "the first day it was reached");
assert.equal(r.favouriteHour, 21);
assert.deepEqual(records([], [], []), { bestDay: null, bestWeek: null, mostClients: null, favouriteHour: null });

console.log("Rhythm checks passed: heatmap grid, best day and week, most clients, favourite hour.");
