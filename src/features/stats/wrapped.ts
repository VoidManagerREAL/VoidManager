// VoidManager Wrapped: the last 7 days in a few facts (hours and how that compares with the week before,
// days played, the busiest day, the alts and games that played most, clients that ended). Pure: no
// React, no IPC, so the node tests can load it.

type Day = { accountId: number; day: number; ms: number };
type Row = { accountId: number; placeId: number; ms: number; lastPlayed: number };
type End = { accountId: number; at: number };

export type Wrapped = {
  /** Playtime in the last 7 days (today included) and the 7 before. */
  ms: number;
  lastMs: number;
  daysPlayed: number;
  /** The day with the most playtime (YYYYMMDD) and how much; null when nothing was played. */
  busiest: { day: number; ms: number } | null;
  /** Accounts by playtime this week, most first (at most 3). */
  topAccounts: { accountId: number; ms: number }[];
  /** How many accounts played at all this week. */
  accountsUsed: number;
  /** Games played this week (last played in it), by their all-time playtime, most first (at most 3),
   * and how many in all. Per-week time per game isn't recorded, so they are ranked, not timed. */
  games: number[];
  gameCount: number;
  /** Clients that crashed, were kicked or hung this week. */
  ends: number;
};

const dayOf = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** The week's facts from per-day playtime, per-game playtime and crashes; `now` decides the week. */
export function wrapped(days: Day[], rows: Row[], ends: End[], now = new Date()): Wrapped {
  const week: number[] = [];
  const before: number[] = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    (i < 7 ? week : before).push(dayOf(d));
  }
  const inWeek = new Set(week);
  const inBefore = new Set(before);
  const perDay = new Map<number, number>();
  const perAccount = new Map<number, number>();
  let ms = 0;
  let lastMs = 0;
  for (const d of days) {
    if (inWeek.has(d.day)) {
      ms += d.ms;
      perDay.set(d.day, (perDay.get(d.day) ?? 0) + d.ms);
      perAccount.set(d.accountId, (perAccount.get(d.accountId) ?? 0) + d.ms);
    } else if (inBefore.has(d.day)) lastMs += d.ms;
  }
  let busiest: Wrapped["busiest"] = null;
  for (const [day, m] of perDay) if (m > 0 && (!busiest || m > busiest.ms)) busiest = { day, ms: m };
  // Midnight six days ago: the week's first moment.
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
  const perGame = new Map<number, number>();
  for (const r of rows) if (r.lastPlayed >= start) perGame.set(r.placeId, (perGame.get(r.placeId) ?? 0) + r.ms);
  const accountsPlayed = [...perAccount].filter(([, m]) => m > 0);
  return {
    ms,
    lastMs,
    daysPlayed: [...perDay.values()].filter((m) => m > 0).length,
    busiest,
    topAccounts: accountsPlayed.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([accountId, m]) => ({ accountId, ms: m })),
    accountsUsed: accountsPlayed.length,
    games: [...perGame].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([placeId]) => placeId),
    gameCount: perGame.size,
    ends: ends.filter((e) => e.at >= start && e.at <= now.getTime()).length,
  };
}
