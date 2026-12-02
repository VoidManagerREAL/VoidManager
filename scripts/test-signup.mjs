import assert from "node:assert/strict";

// The sign-up helper's made-up values follow Roblox's rules.
const { makeUsername, makePassword, makeBirthday, usernameOk } = await import("../src/features/accounts/signup.ts");

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
for (let i = 0; i < 500; i++) {
  const u = makeUsername(rand);
  assert.ok(usernameOk(u), u);
  const p = makePassword(rand);
  assert.equal(p.length, 16);
  assert.match(p, /[a-z]/);
  assert.match(p, /[A-Z]/);
  assert.match(p, /[0-9]/);
  assert.match(p, /[^A-Za-z0-9]/);
  const [y, m, d] = makeBirthday(rand, new Date(2026, 11, 2));
  assert.ok(y >= 2026 - 31 && y <= 2026 - 19, String(y));
  assert.ok(m >= 1 && m <= 12 && d >= 1 && d <= 28);
}
assert.ok(usernameOk("Void_Runner"));
assert.ok(!usernameOk("_Void"));
assert.ok(!usernameOk("Void_"));
assert.ok(!usernameOk("a_b_c"));
assert.ok(!usernameOk("ab"));
assert.ok(!usernameOk("abcdefghijklmnopqrstu"));
console.log("signup ok");
