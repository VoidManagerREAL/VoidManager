import assert from "node:assert/strict";

// The Watcher reads Roblox's disconnect codes out of log reasons.
const { codeOf, CODES } = await import("../src/features/watcher/codes.ts");
assert.equal(codeOf("Disconnection Notification. Reason: 277"), 277);
assert.equal(codeOf("Disconnected from server for reason: Player: 285 (DisconnectClientInitiated)"), 285);
assert.equal(codeOf("Sending disconnect with reason: 267"), 267);
assert.equal(codeOf("Lost connection with reason : You have been kicked from the game"), null);
assert.equal(codeOf("version 1.277.0"), null);
assert.equal(codeOf(null), null);
assert.equal(CODES[285].back, false);
assert.equal(CODES[277].back, true);
console.log("watcher ok");
