// Robux and RAP over time, across accounts. Pure.
type Point = { accountId: number; day: number; robux: number | null; rap: number | null };
export type WealthRow = { day: number; robux: number | null; rap: number | null };

const dayOf = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** The last `n` days (oldest first): each day's total Robux and RAP over the accounts still here, each
 * account counted at its latest reading up to that day. A day before any reading is null. */
export function wealthSeries(points: Point[], accountIds: Set<number>, n = 30, now = new Date()): WealthRow[] {
  const days: number[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  const sorted = points.filter((p) => accountIds.has(p.accountId)).sort((a, b) => a.day - b.day);
  const robux = new Map<number, number>();
  const rap = new Map<number, number>();
  let k = 0;
  return days.map((day) => {
    for (; k < sorted.length && sorted[k]!.day <= day; k++) {
      const p = sorted[k]!;
      if (p.robux !== null) robux.set(p.accountId, p.robux);
      if (p.rap !== null) rap.set(p.accountId, p.rap);
    }
    const sum = (m: Map<number, number>) => (m.size ? [...m.values()].reduce((a, b) => a + b, 0) : null);
    return { day, robux: sum(robux), rap: sum(rap) };
  });
}

/** First and last known values of a series (for "+1,200 in 30 days"); null when fewer than two. */
export function change(values: (number | null)[]): { from: number; to: number } | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length >= 2 ? { from: known[0]!, to: known[known.length - 1]! } : null;
}
