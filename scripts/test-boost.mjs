import assert from "node:assert/strict";

// Boost's one-click setups.
const { PRESETS, presetOf } = await import("../src/features/boost/presets.ts");

const base = { trimEveryMin: 0, fairCap: false, autoSpread: false, adaptive: { enabled: false, background: { cpuCap: 25, eco: true, trimEveryMin: null, affinity: null } } };
const apply = (s, patch) => ({ ...s, ...patch });

assert.equal(presetOf(base), "off");
for (const p of ["max", "balanced", "off"]) {
  const after = apply(base, PRESETS[p](base));
  assert.equal(presetOf(after), p, `${p} reads back as itself`);
  assert.equal(after.adaptive.background.trimEveryMin, null, "the rest of the background limits are kept");
}
assert.equal(presetOf({ ...apply(base, PRESETS.max(base)), trimEveryMin: 30 }), "custom");
console.log("boost ok");
