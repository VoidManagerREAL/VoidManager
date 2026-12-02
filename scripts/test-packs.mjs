import assert from "node:assert/strict";

// Setup packs set what they name and leave the rest; a pack just applied reads as in use.
const { PACKS, packPatch, isPack } = await import("../src/features/packs/packs.ts");
const base = { antiAfk: { enabled: false, intervalMin: 15 }, windowLayout: "off", autoRejoin: false };
for (const p of PACKS) {
  const patch = packPatch(p, base);
  const after = { ...base, ...patch };
  assert.ok(isPack(p, after), p);
  assert.ok(!isPack(p, base), p);
}
assert.equal(packPatch("afk", base).antiAfk.intervalMin, 15);
console.log("packs ok");
