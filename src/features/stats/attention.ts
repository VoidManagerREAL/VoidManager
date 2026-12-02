import type { AccountSummary, Crash, Favourite } from "../../api";
import type { Key } from "../../i18n";
// With its extension, so the node tests (scripts/test-attention.mjs) can load it as it is.
import { health } from "../accounts/healthScore.ts";

/** Something on Stats' Needs-attention list (pure, so it can be tested). */
export type Attention =
  | { kind: "account"; account: AccountSummary; score: number; issues: Key[]; signIn: boolean }
  | { kind: "favourite"; favourite: Favourite; out: number };

/** Accounts with anything off their health (worst first), then favourites that would launch a
 * signed-out account. An account that is only "not checked yet" waits for its first check (the
 * sign-in watch runs it) and is left off, unless the list asks for everything with `strict`. */
export function attention(accounts: AccountSummary[], crashes: Crash[], favourites: Favourite[], now = Date.now(), strict = false): Attention[] {
  const rows: Attention[] = [];
  for (const a of accounts) {
    const { score, issues } = health(a, crashes, now);
    const shown = strict ? issues : issues.filter((k) => k !== "health.unchecked");
    if (!shown.length) continue;
    rows.push({ kind: "account", account: a, score, issues: shown, signIn: a.status === "invalid" || a.status === "challenged" });
  }
  rows.sort((x, y) => (x.kind === "account" && y.kind === "account" ? x.score - y.score || x.account.sortOrder - y.account.sortOrder : 0));
  const bad = new Set(accounts.filter((a) => a.status === "invalid" || a.status === "challenged").map((a) => a.id));
  for (const f of favourites) {
    const out = f.accountIds.filter((id) => bad.has(id)).length;
    if (out) rows.push({ kind: "favourite", favourite: f, out });
  }
  return rows;
}

/** Accounts a "Check all" should ask Roblox about: never checked, or not for a week. */
export function toCheck(accounts: AccountSummary[], now = Date.now()): number[] {
  return accounts.filter((a) => a.status === "unknown" || !a.statusCheckedAt || now - a.statusCheckedAt > 7 * 86_400_000).map((a) => a.id);
}
