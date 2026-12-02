import assert from "node:assert/strict";

// Stats' Needs-attention list and the notification centre's stored history.
const { attention, toCheck } = await import("../src/features/stats/attention.ts");
const { parseHistory, historyText, KEEP_COUNT, KEEP_MS } = await import("../src/ui/noticeHistory.ts");

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const acct = (id, status, checkedAgo = 0, sortOrder = id) => ({ id, userId: id, username: `u${id}`, displayName: `U${id}`, alias: "", status, statusCheckedAt: checkedAgo === null ? null : NOW - checkedAgo, sortOrder });
const crash = (accountId, ago) => ({ accountId, at: NOW - ago });
const fav = (id, accountIds) => ({ id, name: `F${id}`, accountIds });

// Healthy accounts and a never-checked one stay off; the rest come worst first, then favourites.
{
  const accounts = [acct(1, "valid"), acct(2, "unknown", null), acct(3, "challenged"), acct(4, "invalid"), acct(5, "valid", 9 * DAY), acct(6, "valid")];
  const crashes = [1, 2, 3, 4, 5].map(() => crash(6, DAY));
  const rows = attention(accounts, crashes, [fav(1, [1, 4]), fav(2, [1, 6]), fav(3, [3, 4])], NOW);
  assert.deepEqual(rows.map((r) => (r.kind === "account" ? `a${r.account.id}` : `f${r.favourite.id}`)), ["a4", "a3", "a6", "a5", "f1", "f3"]);
  assert.equal(rows[0].signIn, true);
  assert.equal(rows.find((r) => r.kind === "account" && r.account.id === 6).signIn, false);
  assert.deepEqual(rows.find((r) => r.kind === "account" && r.account.id === 6).issues, ["health.manyEnds"]);
  assert.equal(rows.find((r) => r.kind === "favourite" && r.favourite.id === 3).out, 2);
  // strict: the never-checked one too.
  assert.ok(attention(accounts, [], [], NOW, true).some((r) => r.kind === "account" && r.account.id === 2));
  // Old crashes don't count.
  assert.equal(attention([acct(1, "valid")], [1, 2, 3, 4, 5].map(() => crash(1, 8 * DAY)), [], NOW).length, 0);
  assert.deepEqual(toCheck(accounts, NOW), [2, 5]);
}

// History: kept newest first, recent only, broken entries skipped, never throws.
{
  const good = [
    { text: "older", tone: "ok", at: NOW - 2 * DAY },
    { text: "newer", tone: "error", at: NOW - 1000 },
    { text: "too old", tone: "ok", at: NOW - KEEP_MS - 1 },
    { text: "", tone: "ok", at: NOW },
    { text: "future", tone: "ok", at: NOW + 10 * 60_000 },
    { text: 5, tone: "ok", at: NOW },
    null,
    { text: "odd tone", tone: "loud", at: NOW - 5000 },
  ];
  assert.deepEqual(parseHistory(JSON.stringify(good), NOW).map((n) => `${n.text}:${n.tone}`), ["newer:error", "odd tone:ok", "older:ok"]);
  for (const bad of [null, undefined, "", "{", "{}", "42", '"x"']) assert.deepEqual(parseHistory(bad, NOW), []);
  const many = Array.from({ length: 150 }, (_, i) => ({ text: `n${i}`, tone: "ok", at: NOW - i * 1000, id: i, earlier: true }));
  const back = parseHistory(historyText(many), NOW);
  assert.equal(back.length, KEEP_COUNT);
  assert.equal(back[0].text, "n0");
  assert.ok(!("id" in JSON.parse(historyText(many))[0]), "only text, tone and time are stored");
  assert.equal(parseHistory(historyText([{ text: "x".repeat(2000), tone: "ok", at: NOW }]), NOW)[0].text.length, 500);
}

console.log("attention: ok");

// Smart groups.
{
  const { inSmart, lastPlayedOf, parseSmart, ruleMatches } = await import("../src/features/accounts/smartRules.ts");
  const a = { ...acct(1, "valid"), alias: "Farm 1", notes: "pet farm", groupIds: [3], favourite: false, main: false, createdAt: NOW - 2 * DAY };
  const b = { ...acct(2, "invalid"), alias: "", notes: "", groupIds: [], favourite: true, main: true, createdAt: NOW - 60 * DAY };
  const ctx = { now: NOW, lastPlayed: lastPlayedOf([{ accountId: 1, lastPlayed: NOW - 3 * DAY }, { accountId: 1, lastPlayed: NOW - DAY }]), robux: new Map([[1, 500], [2, 2000]]), running: new Set([2]) };
  assert.equal(ctx.lastPlayed.get(1), NOW - DAY);
  const yes = (acc, kind, value, not) => ruleMatches(acc, { kind, value, not }, ctx);
  assert.ok(yes(a, "text", "FARM") && !yes(b, "text", "farm") && !yes(a, "text", "  "));
  assert.ok(yes(b, "status", "invalid") && !yes(a, "status", "invalid") && yes(a, "status", "invalid", true));
  assert.ok(yes(a, "inGroup", "3") && yes(b, "noGroup") && yes(b, "favourite") && yes(b, "main") && yes(b, "running"));
  assert.ok(yes(a, "playedWithin", 2) && !yes(a, "playedWithin", 0.5) && yes(b, "notPlayedFor", 14) && !yes(a, "notPlayedFor", 14));
  assert.ok(yes(b, "robuxAtLeast", 1000) && !yes(a, "robuxAtLeast", 1000) && !yes({ ...a, id: 9 }, "robuxAtLeast", 0));
  assert.ok(yes(a, "addedWithin", 7) && !yes(b, "addedWithin", 7));
  const g = { id: "x", name: "X", color: "#fff", any: false, rules: [{ kind: "text", value: "farm" }, { kind: "status", value: "valid" }] };
  assert.ok(inSmart(a, g, ctx) && !inSmart(b, g, ctx));
  assert.ok(inSmart(b, { ...g, any: true, rules: [...g.rules, { kind: "main" }] }, ctx));
  assert.ok(!inSmart(a, { ...g, rules: [] }, ctx));
  const parsed = parseSmart([g, { id: "", name: "bad", rules: [] }, { id: "y", name: "Y", rules: [{ kind: "nope" }, { kind: "robuxAtLeast", value: "abc" }, { kind: "main", not: true }] }, null, 5]);
  assert.deepEqual(parsed.map((p) => p.id), ["x", "y"]);
  assert.deepEqual(parsed[1].rules, [{ kind: "main", not: true }]);
  assert.deepEqual(parseSmart("nope"), []);
}

console.log("smart groups: ok");

// Playtest squad.
{
  const { pickSquad, parsePlaytest, MAX_SQUAD } = await import("../src/features/launch/playtest.ts");
  const acc = (id, status, extra = {}) => ({ ...acct(id, status), main: false, groupIds: [], ...extra });
  const list = [acc(5, "valid", { sortOrder: 0 }), acc(1, "valid", { main: true }), acc(2, "invalid"), acc(3, "unknown", { groupIds: [7] }), acc(4, "valid", { groupIds: [7] }), acc(6, "challenged"), acc(7, "valid")];
  assert.deepEqual(pickSquad(list, new Set(), null, 10).map((a) => a.id), [5, 3, 4, 7]);
  assert.deepEqual(pickSquad(list, new Set([4]), null, 2).map((a) => a.id), [5, 3]);
  assert.deepEqual(pickSquad(list, new Set(), 7, 10).map((a) => a.id), [3, 4]);
  assert.deepEqual(pickSquad(list, new Set(), null, 0), []);
  assert.deepEqual(parsePlaytest({ place: "123", count: 4, groupId: 2, light: false, squad: [1, "x", 3] }), { place: "123", count: 4, groupId: 2, light: false, squad: [1, 3] });
  assert.deepEqual(parsePlaytest(null), { place: "", count: 3, groupId: null, light: true, squad: [] });
  assert.equal(parsePlaytest({ count: MAX_SQUAD + 1 }).count, 3);
}

console.log("playtest: ok");

// VoidManager Wrapped.
{
  const { wrapped } = await import("../src/features/stats/wrapped.ts");
  const now = new Date(2026, 10, 28, 15, 0); // Sat 28 Nov 2026, 15:00 local
  const D = (y, m, d) => y * 10_000 + m * 100 + d;
  const H = 3_600_000;
  const days = [
    { accountId: 1, day: D(2026, 11, 28), ms: 2 * H },
    { accountId: 2, day: D(2026, 11, 28), ms: 1 * H },
    { accountId: 1, day: D(2026, 11, 25), ms: 4 * H },
    { accountId: 3, day: D(2026, 11, 22), ms: 1 * H }, // first day of the week (6 days ago)
    { accountId: 1, day: D(2026, 11, 21), ms: 5 * H }, // the week before
    { accountId: 1, day: D(2026, 11, 14), ms: 9 * H }, // two weeks ago: neither
    { accountId: 4, day: D(2026, 11, 27), ms: 0 },
  ];
  const start = new Date(2026, 10, 22).getTime();
  const rows = [
    { accountId: 1, placeId: 10, ms: 50 * H, lastPlayed: start + 1000 },
    { accountId: 2, placeId: 10, ms: 5 * H, lastPlayed: now.getTime() },
    { accountId: 1, placeId: 20, ms: 80 * H, lastPlayed: now.getTime() - H },
    { accountId: 1, placeId: 30, ms: 900 * H, lastPlayed: start - 1000 }, // last played before the week
  ];
  const w = wrapped(days, rows, [{ accountId: 1, at: now.getTime() - H }, { accountId: 1, at: start - 1 }], now);
  assert.equal(w.ms, 8 * H);
  assert.equal(w.lastMs, 5 * H);
  assert.equal(w.daysPlayed, 3);
  assert.deepEqual(w.busiest, { day: D(2026, 11, 25), ms: 4 * H });
  assert.deepEqual(w.topAccounts, [{ accountId: 1, ms: 6 * H }, { accountId: 2, ms: H }, { accountId: 3, ms: H }]);
  assert.equal(w.accountsUsed, 3);
  assert.deepEqual(w.games, [20, 10]);
  assert.equal(w.gameCount, 2);
  assert.equal(w.ends, 1);
  const empty = wrapped([], [], [], now);
  assert.equal(empty.busiest, null);
  assert.equal(empty.daysPlayed + empty.ms + empty.gameCount, 0);
}

console.log("wrapped: ok");

// Link vault and checklists.
{
  const { parseLinks, filterLinks, allTags, tagsOf } = await import("../src/features/launch/linkVault.ts");
  assert.deepEqual(tagsOf(" VIP, farm  vip,Dev"), ["vip", "farm", "dev"]);
  const links = parseLinks([
    { id: "a", name: "Farm VIP", link: "https://www.roblox.com/share?code=x&type=Server", notes: "renews 3rd", tags: ["vip", "Farm"], at: 2 },
    { id: "b", name: "", link: "4410028153", notes: "", tags: ["dev"], at: 5 },
    { id: "", link: "x" }, { id: "c", link: "  " }, null, "nope",
  ]);
  assert.deepEqual(links.map((l) => l.id), ["a", "b"]);
  assert.equal(links[1].name, "4410028153");
  assert.deepEqual(links[0].tags, ["vip", "farm"]);
  assert.deepEqual(filterLinks(links, "", null).map((l) => l.id), ["b", "a"]);
  assert.deepEqual(filterLinks(links, "RENEWS", null).map((l) => l.id), ["a"]);
  assert.deepEqual(filterLinks(links, "", "dev").map((l) => l.id), ["b"]);
  assert.deepEqual(allTags([...links, { ...links[0], id: "z" }]), ["farm", "vip", "dev"]);
  assert.deepEqual(parseLinks({}), []);
}
{
  const { parseChecklists, isDone, toggled, openCount } = await import("../src/features/accounts/checklist.ts");
  const today = 20261128;
  const c = parseChecklists({ "5": [{ id: "a", text: "Claim daily", daily: true, done: 20261127 }, { id: "b", text: "Buy pass", daily: false, done: 1 }, { id: "c", text: " " }], x: [], "6": "no" });
  assert.deepEqual(Object.keys(c), ["5"]);
  const [daily, once] = c["5"];
  assert.equal(isDone(daily, today), false, "yesterday's tick is gone today");
  assert.equal(isDone(once, today), true);
  assert.equal(isDone(toggled(daily, today), today), true);
  assert.equal(toggled(daily, today).done, today);
  assert.equal(isDone(toggled(once, today), today), false);
  assert.equal(openCount(c["5"], today), 1);
  assert.deepEqual(parseChecklists([1]), {});
}

console.log("links and checklists: ok");

// Kick analytics per game.
{
  const { endsByGame } = await import("../src/features/stats/endsByGame.ts");
  const e = (placeId, kind, reason = null) => ({ placeId, kind, reason });
  const got = endsByGame([e(1, "disconnect", "Kicked: AFK"), e(1, "disconnect", "Kicked: AFK"), e(1, "crash"), e(1, "disconnect", "Lost connection"), e(2, "hang"), e(2, "mem"), e(null, "crash"), e(3, "timed")]);
  assert.deepEqual(got, [
    { placeId: 1, total: 4, kinds: { disconnect: 3, crash: 1 }, topReason: "Kicked: AFK" },
    { placeId: 2, total: 1, kinds: { hang: 1 }, topReason: null },
  ]);
  assert.equal(endsByGame([], 3).length, 0);
}

console.log("ends by game: ok");

// Self-test.
{
  const { selfTest, webviewVersion } = await import("../src/features/settings/selfTest.ts");
  const good = { robloxPath: "C:/R", robloxOutdated: false, multiActive: true, multiBlocked: 0, vaultMode: "master", hasRecovery: true, signInWatch: true, autoBackupDays: 3, signedOut: 0, webview: 131 };
  assert.ok(selfTest(good).every((c) => c.ok));
  const bad = selfTest({ ...good, robloxPath: null, autoBackupDays: 0, hasRecovery: false });
  assert.deepEqual(bad.slice(0, 3).map((c) => c.id), ["roblox", "recovery", "backups"]);
  assert.ok(selfTest({ ...good, vaultMode: "dpapi", hasRecovery: false }).find((c) => c.id === "recovery").ok);
  assert.equal(webviewVersion("Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70"), 131);
  assert.equal(webviewVersion("Firefox"), null);
}

console.log("self-test: ok");

// Robux history.
{
  const { wealthSeries, change } = await import("../src/features/stats/wealth.ts");
  const now = new Date(2026, 10, 28);
  const pts = [
    { accountId: 1, day: 20261126, robux: 100, rap: null },
    { accountId: 2, day: 20261127, robux: 50, rap: 1000 },
    { accountId: 1, day: 20261128, robux: 150, rap: null },
    { accountId: 9, day: 20261128, robux: 99999, rap: null }, // removed account
  ];
  const s = wealthSeries(pts, new Set([1, 2]), 4, now);
  assert.deepEqual(s, [
    { day: 20261125, robux: null, rap: null },
    { day: 20261126, robux: 100, rap: null },
    { day: 20261127, robux: 150, rap: 1000 },
    { day: 20261128, robux: 200, rap: 1000 },
  ]);
  assert.deepEqual(change(s.map((r) => r.robux)), { from: 100, to: 200 });
  assert.equal(change([null, 5]), null);
}

console.log("wealth: ok");
