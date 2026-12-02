import assert from "node:assert/strict";

// Macro steps: key names by keyboard position, new steps, the one-line summary.
const { keyName, STARTERS, summaryOf } = await import("../src/features/macros/steps.ts");

assert.equal(keyName("KeyW"), "W");
assert.equal(keyName("Digit0"), "0");
assert.equal(keyName("Numpad7"), "7");
assert.equal(keyName("F12"), "F12");
assert.equal(keyName("F13"), null);
assert.equal(keyName("Space"), "Space");
assert.equal(keyName("ShiftRight"), "Shift");
assert.equal(keyName("ArrowLeft"), "Left");
assert.equal(keyName("Slash"), "/");
assert.equal(keyName("MetaLeft"), null);
for (const k of Object.keys(STARTERS)) assert.equal(STARTERS[k]().kind, k);

const say = { steps: (n) => `${n} steps`, times: (n) => `${n} times`, every: (n) => `every ${n} min`, all: "All clients" };
const m = { id: "m1", name: "x", steps: [STARTERS.key(), STARTERS.wait()], times: 1, everyMin: 0, accounts: [] };
assert.equal(summaryOf(m, [], say), "2 steps · All clients");
assert.equal(summaryOf({ ...m, times: 3, everyMin: 10, accounts: [2] }, ["Alt 01"], say), "2 steps · 3 times · every 10 min · Alt 01");
console.log("macros ok");

// Share codes round-trip; anything else is refused.
{
  const { shareCode, fromShareCode, TEMPLATES } = await import("../src/features/macros/steps.ts");
  const m = { id: "m3", name: "Jump ✓", steps: TEMPLATES[1].steps, times: 20, everyMin: 0, accounts: [4, 5], trigger: { x: 0.25, y: 0.5, color: "#30c060", tolerance: 8, cooldownS: 10, notify: false } };
  const back = fromShareCode(shareCode(m));
  assert.deepEqual(back, { ...m, id: "", accounts: [] });
  assert.equal(fromShareCode("hello"), null);
  assert.equal(fromShareCode("VMM1.!!!"), null);
  console.log("share codes ok");
}
