import assert from "node:assert/strict";

// Dev page sums: DevEx, the marketplace fee, and join links.
const { devex, earned, priceFor, joinLinks, DEVEX_MIN } = await import("../src/features/dev/robux.ts");

assert.equal(devex(DEVEX_MIN, "standard"), 114);
assert.equal(devex(100_000, "standard"), 380);
assert.equal(devex(100_000, "legacy"), 350);
assert.equal(devex(30_000, "us18"), 162);
assert.equal(devex(-5, "standard"), 0);
assert.equal(earned(100), 70);
assert.equal(earned(99), 69, "rounded down");
assert.equal(priceFor(70), 100);
assert.equal(priceFor(71), 102);
assert.ok(earned(priceFor(1234)) >= 1234);

const l = joinLinks(4410028153, "code=a b&x", "");
assert.equal(l.web, "https://www.roblox.com/games/start?placeId=4410028153&launchData=code%3Da+b%26x");
assert.equal(l.app, "roblox://experiences/start?placeId=4410028153&launchData=code%3Da+b%26x");
const s = joinLinks(1, "", "9a2f1c3e-1111-2222-3333-444455556666");
assert.equal(s.web, null, "a server has no web link");
assert.ok(s.app.endsWith("gameInstanceId=9a2f1c3e-1111-2222-3333-444455556666"));

console.log("Dev checks passed: DevEx rates, marketplace fee, join links.");
