// Saved servers and the player blocklist as stored (checked on the way back in), and the Most
// friends pick. Pure, for scripts/test-servers.mjs.
import type { GameServer } from "../../bindings/GameServer";

export type Bookmark = { placeId: number; jobId: string; game: string; note: string; at: number };
export type Blocked = { userId: number; name: string };

export const MAX_BOOKMARKS = 40;
/** As many as one presence request asks about. */
export const MAX_BLOCKED = 50;
const JOB = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseBookmarks(raw: unknown): Bookmark[] {
  if (!Array.isArray(raw)) return [];
  const out: Bookmark[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object") continue;
    if (!Number.isSafeInteger(b.placeId) || b.placeId <= 0 || typeof b.jobId !== "string" || !JOB.test(b.jobId)) continue;
    if (out.some((x) => x.jobId === b.jobId)) continue;
    out.push({
      placeId: b.placeId,
      jobId: b.jobId,
      game: typeof b.game === "string" ? b.game.slice(0, 80) : "",
      note: typeof b.note === "string" ? b.note.slice(0, 80) : "",
      at: Number.isFinite(b.at) ? b.at : 0,
    });
    if (out.length === MAX_BOOKMARKS) break;
  }
  return out;
}

export function parseBlocked(raw: unknown): Blocked[] {
  if (!Array.isArray(raw)) return [];
  const out: Blocked[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object" || !Number.isSafeInteger(b.userId) || b.userId <= 0) continue;
    if (out.some((x) => x.userId === b.userId)) continue;
    out.push({ userId: b.userId, name: typeof b.name === "string" ? b.name.slice(0, 40) : String(b.userId) });
    if (out.length === MAX_BLOCKED) break;
  }
  return out;
}

/** The loaded server with the most of the asking account's friends, none in a blocked one. */
export function mostFriends(servers: GameServer[], blocked: Map<string, string[]>): GameServer | null {
  let best: GameServer | null = null;
  for (const s of servers) {
    if (!s.friendCount || blocked.has(s.id) || s.playing >= s.maxPlayers) continue;
    if (!best || s.friendCount > (best.friendCount ?? 0)) best = s;
  }
  return best;
}


/** "Best fit": the fullest loaded server where all `n` accounts still fit together, none in a
 * blocked one, so the group joins a lively server without splitting (an idea from MultiAlt). */
export function bestFit(servers: GameServer[], n: number, blocked: Map<string, string[]>): GameServer | null {
  let best: GameServer | null = null;
  for (const s of servers) {
    if (n < 1 || blocked.has(s.id) || s.maxPlayers - s.playing < n) continue;
    if (!best || s.playing > best.playing) best = s;
  }
  return best;
}
