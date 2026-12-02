import assert from "node:assert/strict";

// Server browser lists: saved servers and the blocklist as read back, and Most friends.
const { parseBookmarks, parseBlocked, mostFriends, MAX_BLOCKED } = await import("../src/features/servers/serverLists.ts");

const job = "9a2f1c3e-1111-2222-3333-444455556666";
const b = parseBookmarks([
  { placeId: 5, jobId: job, game: "Sky", note: "good", at: 1 },
  { placeId: 5, jobId: job, note: "again" },
  { placeId: 5, jobId: "nope" },
  { placeId: -1, jobId: "9a2f1c3e-1111-2222-3333-444455556667" },
  null,
]);
assert.deepEqual(b, [{ placeId: 5, jobId: job, game: "Sky", note: "good", at: 1 }]);
assert.deepEqual(parseBookmarks("x"), []);

const bl = parseBlocked([{ userId: 1, name: "a" }, { userId: 1, name: "b" }, { userId: 0 }, { userId: 2 }]);
assert.deepEqual(bl, [{ userId: 1, name: "a" }, { userId: 2, name: "2" }]);
assert.equal(parseBlocked(Array.from({ length: 80 }, (_, i) => ({ userId: i + 1, name: "x" }))).length, MAX_BLOCKED);

const s = (id, friendCount, playing = 5, maxPlayers = 10) => ({ id, playing, maxPlayers, fps: null, ping: null, friendCount });
assert.equal(mostFriends([s("a", 1), s("b", 3), s("c", 2)], new Map())?.id, "b");
assert.equal(mostFriends([s("a", 1), s("b", 3)], new Map([["b", ["x"]]]))?.id, "a", "a blocked server is passed over");
assert.equal(mostFriends([s("a", 4, 10, 10), s("b", 1)], new Map())?.id, "b", "a full server is passed over");
assert.equal(mostFriends([s("a", null), s("b", 0)], new Map()), null);
console.log("servers ok");

// Best fit: the fullest server with room for the whole group.
const { bestFit } = await import("../src/features/servers/serverLists.ts");
const b2 = (id, playing, max = 10) => ({ id, playing, maxPlayers: max, fps: null, ping: null, friendCount: null });
assert.equal(bestFit([b2("a", 3), b2("b", 8), b2("c", 6)], 2, new Map())?.id, "b", "8 of 10 leaves room for 2");
assert.equal(bestFit([b2("a", 3), b2("b", 9), b2("c", 6)], 2, new Map())?.id, "c", "9 of 10 doesn't");
assert.equal(bestFit([b2("a", 3), b2("c", 6)], 2, new Map([["c", ["x"]]]))?.id, "a", "a blocked server is passed over");
assert.equal(bestFit([b2("a", 10)], 1, new Map()), null);
assert.equal(bestFit([b2("a", 1)], 0, new Map()), null);
console.log("best fit ok");
