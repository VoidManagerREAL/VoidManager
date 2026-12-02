// Playtest squad: N of your alts into one test place, in the same server, for multiplayer testing.
// Pure (no React, no IPC), so the node tests can load it.
import type { AccountSummary } from "../../api";

/** What Playtest remembers on this PC: the test place, how many, from which group, light clients,
 * and the accounts of the last squad (so it can be closed again). */
export type PlaytestPrefs = { place: string; count: number; groupId: number | null; light: boolean; squad: number[] };
export const PLAYTEST_DEFAULTS: PlaytestPrefs = { place: "", count: 3, groupId: null, light: true, squad: [] };
export const MAX_SQUAD = 20;
/** Light clients: this FPS cap (and Roblox's lowest graphics, as every alt). */
export const LIGHT_FPS = 15;

/** The testers: signed-in (or not yet checked) accounts that aren't the main one and aren't already
 * running, from the group if one is set, in the accounts' own order; at most `count`. */
export function pickSquad(accounts: AccountSummary[], running: Set<number>, groupId: number | null, count: number): AccountSummary[] {
  return accounts
    .filter((a) => !a.main && a.status !== "invalid" && a.status !== "challenged" && !running.has(a.id) && (groupId === null || a.groupIds.includes(groupId)))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, Math.max(0, Math.min(count, MAX_SQUAD)));
}

/** Stored prefs, checked (anything off falls back to the default). */
export function parsePlaytest(raw: unknown): PlaytestPrefs {
  const p = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const count = Number(p.count);
  return {
    place: typeof p.place === "string" ? p.place.slice(0, 300) : "",
    count: Number.isInteger(count) && count >= 1 && count <= MAX_SQUAD ? count : PLAYTEST_DEFAULTS.count,
    groupId: typeof p.groupId === "number" && Number.isSafeInteger(p.groupId) ? p.groupId : null,
    light: typeof p.light === "boolean" ? p.light : true,
    squad: Array.isArray(p.squad) ? p.squad.filter((n): n is number => Number.isSafeInteger(n)).slice(0, MAX_SQUAD) : [],
  };
}
