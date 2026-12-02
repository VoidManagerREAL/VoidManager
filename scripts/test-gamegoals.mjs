import assert from "node:assert/strict";

// Stats' per-game goals: the stored list and each goal's streaks.
const { parseGoals, progressOf, MAX_GOALS } = await import("../src/features/stats/gameGoals.ts");

const NOW = new Date(2026, 10, 28, 15, 0);
const day = (back) => {
  const d = new Date(2026, 10, 28 - back);
  return d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();
};
const MIN = 60_000;
const P = 4410028153;

// Stored list: junk and repeats dropped, capped.
assert.deepEqual(parseGoals("not json"), []);
assert.deepEqual(parseGoals('{"placeId":1}'), []);
assert.deepEqual(parseGoals('[{"placeId":1,"minutes":30},{"placeId":1,"minutes":60},{"placeId":-2,"minutes":30},{"placeId":3,"minutes":0},{"placeId":4,"minutes":45.4}]'), [{ placeId: 1, minutes: 30 }, { placeId: 4, minutes: 45 }]);
assert.equal(parseGoals(JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ placeId: i + 1, minutes: 30 })))).length, MAX_GOALS);

// Met yesterday and the 2 days before; today not yet: the streak still counts 3.
{
  const days = [
    { placeId: P, day: day(0), ms: 10 * MIN },
    { placeId: P, day: day(1), ms: 30 * MIN },
    { placeId: P, day: day(2), ms: 31 * MIN },
    { placeId: P, day: day(3), ms: 45 * MIN },
    { placeId: P, day: day(4), ms: 5 * MIN },
    { placeId: 99, day: day(4), ms: 500 * MIN },
  ];
  const p = progressOf(days, { placeId: P, minutes: 30 }, NOW);
  assert.deepEqual(p, { today: 10 * MIN, streak: 3, best: 3, week: 3 });
  // Met today too: 4.
  const more = progressOf([...days, { placeId: P, day: day(0), ms: 25 * MIN }], { placeId: P, minutes: 30 }, NOW);
  assert.equal(more.streak, 4);
}

// A gap breaks the streak; the best run before it is kept, across a month's end.
{
  const days = [day(0), day(1), day(5), day(6), day(7), day(8), day(27), day(28)].map((d) => ({ placeId: P, day: d, ms: 60 * MIN }));
  const p = progressOf(days, { placeId: P, minutes: 60 }, NOW);
  assert.equal(p.streak, 2);
  assert.equal(p.best, 4);
  assert.equal(p.week, 4);
}

// Nothing recorded.
assert.deepEqual(progressOf([], { placeId: P, minutes: 30 }, NOW), { today: 0, streak: 0, best: 0, week: 0 });

console.log("Game goal checks passed: stored list, streaks, best run, week.");
