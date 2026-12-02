// Smart groups: groups whose accounts are picked by rules ("signed out", "not played for 14 days",
// "notes contain farm") instead of by hand, so they keep themselves up to date. Pure: no React, no
// IPC, so the node tests can load it.
import type { AccountSummary } from "../../api";

export type RuleKind =
  | "status" // value: an AccountStatus
  | "text" // name, display name, alias or notes contain value (any case)
  | "inGroup" // value: a group id
  | "noGroup"
  | "favourite"
  | "main"
  | "playedWithin" // played in the last `value` days
  | "notPlayedFor" // not played in the last `value` days (never counts)
  | "robuxAtLeast" // last read Robux of at least `value`
  | "addedWithin" // added to VoidManager in the last `value` days
  | "running"; // a client is running for it now

export type Rule = { kind: RuleKind; value?: string | number; not?: boolean };
export type SmartGroup = { id: string; name: string; color: string; any: boolean; rules: Rule[] };

/** What the rules can look at besides the account itself. */
export type RuleCtx = { now: number; lastPlayed: Map<number, number>; robux: Map<number, number>; running: Set<number> };

const DAY = 86_400_000;
const KINDS: readonly RuleKind[] = ["status", "text", "inGroup", "noGroup", "favourite", "main", "playedWithin", "notPlayedFor", "robuxAtLeast", "addedWithin", "running"];
/** Kinds that take a number of days, or of Robux. */
export const NUMBER_KINDS: readonly RuleKind[] = ["playedWithin", "notPlayedFor", "robuxAtLeast", "addedWithin"];
export const MAX_SMART = 30;
export const MAX_RULES = 8;

const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

/** One rule on one account. */
export function ruleMatches(a: AccountSummary, r: Rule, c: RuleCtx): boolean {
  const hit = ((): boolean => {
    switch (r.kind) {
      case "status":
        return a.status === r.value;
      case "text": {
        const needle = String(r.value ?? "").trim().toLowerCase();
        return !!needle && `${a.alias}\n${a.displayName}\n${a.username}\n${a.notes}`.toLowerCase().includes(needle);
      }
      case "inGroup":
        return a.groupIds.includes(num(r.value));
      case "noGroup":
        return a.groupIds.length === 0;
      case "favourite":
        return a.favourite;
      case "main":
        return a.main;
      case "playedWithin": {
        const at = c.lastPlayed.get(a.id);
        return at !== undefined && c.now - at <= num(r.value) * DAY;
      }
      case "notPlayedFor": {
        const at = c.lastPlayed.get(a.id);
        return at === undefined || c.now - at > num(r.value) * DAY;
      }
      case "robuxAtLeast":
        return (c.robux.get(a.id) ?? -1) >= num(r.value);
      case "addedWithin":
        return c.now - a.createdAt <= num(r.value) * DAY;
      case "running":
        return c.running.has(a.id);
    }
  })();
  return r.not ? !hit : hit;
}

/** Whether an account is in a smart group: every rule (or, with `any`, one of them). A group with no
 * rules has no accounts. */
export function inSmart(a: AccountSummary, g: SmartGroup, c: RuleCtx): boolean {
  if (!g.rules.length) return false;
  return g.any ? g.rules.some((r) => ruleMatches(a, r, c)) : g.rules.every((r) => ruleMatches(a, r, c));
}

/** The last time each account played anything (from playtime rows: accountId, lastPlayed). */
export function lastPlayedOf(rows: readonly { accountId: number; lastPlayed: number }[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of rows) if ((m.get(r.accountId) ?? 0) < r.lastPlayed) m.set(r.accountId, r.lastPlayed);
  return m;
}

/** Stored smart groups, checked: anything that doesn't fit is dropped rather than failing them all. */
export function parseSmart(raw: unknown): SmartGroup[] {
  if (!Array.isArray(raw)) return [];
  const out: SmartGroup[] = [];
  for (const g of raw) {
    if (!g || typeof g !== "object") continue;
    const { id, name, color, any, rules } = g as Record<string, unknown>;
    if (typeof id !== "string" || !id || typeof name !== "string" || !name.trim() || !Array.isArray(rules)) continue;
    const checked: Rule[] = [];
    for (const r of rules) {
      if (!r || typeof r !== "object") continue;
      const { kind, value, not } = r as Record<string, unknown>;
      if (!KINDS.includes(kind as RuleKind)) continue;
      if (NUMBER_KINDS.includes(kind as RuleKind) && !(Number.isFinite(num(value)) && num(value) >= 0)) continue;
      checked.push({ kind: kind as RuleKind, ...(value !== undefined && { value: value as string | number }), ...(not === true && { not: true }) });
    }
    out.push({ id, name: name.slice(0, 32), color: typeof color === "string" ? color : "#B49CFF", any: any === true, rules: checked.slice(0, MAX_RULES) });
    if (out.length === MAX_SMART) break;
  }
  return out;
}
