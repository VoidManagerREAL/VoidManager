import { test } from "node:test";
import assert from "node:assert/strict";
import { PermissionFlagsBits as P } from "discord.js";
import { ccMisses, cooldownDays, fmtDuration, parseCount, parseDuration, pickWinners, ticketName } from "../src/util.js";
import { merged } from "../src/store.js";
import { CHANNELS, overwritesFor } from "../src/layout.js";
import { automodRules } from "../src/automod.js";

test("durations read like people write them", () => {
  assert.equal(parseDuration("10m"), 600_000);
  assert.equal(parseDuration("1h30m"), 5_400_000);
  assert.equal(parseDuration("2d"), 172_800_000);
  assert.equal(parseDuration("soon"), null);
  assert.equal(parseDuration("0m"), null);
  assert.equal(fmtDuration(5_400_000), "1h 30m");
});
test("follower counts accept k and m", () => {
  assert.equal(parseCount("1.2k"), 1200);
  assert.equal(parseCount("3,400"), 3400);
  assert.equal(parseCount("2M"), 2_000_000);
  assert.equal(parseCount("lots"), null);
});
test("winners are different people, never more than entered", () => {
  const w = pickWinners(["a", "b", "c", "a"], 5);
  assert.equal(w.length, 3);
  assert.equal(new Set(w).size, 3);
  assert.deepEqual(pickWinners([], 2), []);
});
test("creator applications are checked against the requirements", () => {
  const req = { minFollowers: 500, minViews: 200, platforms: ["YouTube", "TikTok"] };
  const ok = { platform: "youtube", link: "https://youtube.com/@x", followers: 900, views: 300 };
  assert.deepEqual(ccMisses(ok, req), []);
  assert.equal(ccMisses({ ...ok, followers: 100 }, req).length, 1);
  assert.equal(ccMisses({ ...ok, platform: "Kick", views: null, link: "my channel" }, req).length, 3);
});
test("declined applicants wait a week", () => {
  const now = Date.now();
  assert.equal(cooldownDays({ status: "declined", at: now - 86_400_000 }, now), 6);
  assert.equal(cooldownDays({ status: "declined", at: now - 8 * 86_400_000 }, now), 0);
  assert.equal(cooldownDays({ status: "accepted", at: now }, now), 0);
});
test("ticket names are safe channel names", () => {
  assert.equal(ticketName(7, "Void.Flare!"), "ticket-0007-voidflare");
});
test("saved data from an older bot gets the new parts", () => {
  const d = merged({ cases: 4, cc: { minFollowers: 10 } });
  assert.equal(d.cases, 4);
  assert.equal(d.cc.minFollowers, 10);
  assert.equal(d.cc.minViews, 200);
  assert.deepEqual(d.giveaways, {});
});
test("creator channels: everyone reads videos, only creators post; the lounge is creators only", () => {
  const ids = { everyone: "1", mod: "2", me: "3", cc: "4" };
  const v = overwritesFor(CHANNELS.cccontent, ids);
  assert.ok(v.find((o) => o.id === "1").deny.includes(P.SendMessages));
  assert.ok(v.find((o) => o.id === "4").allow.includes(P.SendMessages));
  const l = overwritesFor(CHANNELS.cclounge, ids);
  assert.ok(l.find((o) => o.id === "1").deny.includes(P.ViewChannel));
});
test("AutoMod rules exempt staff and report to the mod log", () => {
  const rules = automodRules({ logChannel: "9", exempt: ["2"] });
  assert.equal(new Set(rules.map((r) => r.name)).size, rules.length);
  for (const r of rules) assert.deepEqual(r.exemptRoles, ["2"]);
  assert.ok(rules.every((r) => r.actions.some((a) => a.metadata?.channel === "9")));
});
