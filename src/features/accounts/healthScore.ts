import type { AccountSummary, Crash } from "../../api";
import type { Key } from "../../i18n";

const DAY = 86_400_000;

/** An account's health, 0 to 100, and what took points off (pure): its sign-in, how lately that
 * was checked, and how often its clients crashed or were kicked this week. */
export function health(a: AccountSummary, crashes: Crash[], now = Date.now()): { score: number; issues: Key[] } {
  const issues: Key[] = [];
  let score = 100;
  if (a.status === "invalid") (score -= 60), issues.push("health.signedOut");
  else if (a.status === "challenged") (score -= 40), issues.push("health.challenged");
  else if (a.status === "unknown") (score -= 15), issues.push("health.unchecked");
  const age = a.statusCheckedAt ? now - a.statusCheckedAt : Infinity;
  if (a.status !== "unknown" && age > 7 * DAY) (score -= 15), issues.push("health.stale");
  const ends = crashes.filter((c) => c.accountId === a.id && now - c.at < 7 * DAY).length;
  if (ends >= 5) (score -= 25), issues.push("health.manyEnds");
  else if (ends >= 2) (score -= 10), issues.push("health.someEnds");
  return { score: Math.max(0, score), issues };
}
