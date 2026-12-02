// Stats › Rhythm: the heatmap grid and the records (pure, tested by scripts/test-rhythm.mjs).
import type { DayPeak } from "../../bindings/DayPeak";
import type { HourCell } from "../../bindings/HourCell";

/** 7 rows (Monday first) × 24 hours of ms, and the largest cell (for shading). */
export function grid(cells: HourCell[]): { rows: number[][]; max: number } {
  const rows = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  for (const c of cells) {
    if (c.weekday > 6 || c.hour > 23) continue;
    // Monday first: Sunday (0) goes last.
    rows[(c.weekday + 6) % 7][c.hour] += c.ms;
  }
  return { rows, max: Math.max(0, ...rows.flat()) };
}

export type Records = {
  bestDay: { day: number; ms: number } | null;
  bestWeek: { from: number; ms: number } | null;
  mostClients: { day: number; clients: number } | null;
  favouriteHour: number | null;
};

const dateOf = (day: number) => new Date(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100);
const dayOf = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** All-time bests from the days kept: the best day, the best 7 days in a row, the most clients at
 * once, and the hour most played. */
export function records(days: { day: number; ms: number }[], peaks: DayPeak[], cells: HourCell[]): Records {
  const perDay = new Map<number, number>();
  for (const d of days) perDay.set(d.day, (perDay.get(d.day) ?? 0) + d.ms);
  let bestDay: Records["bestDay"] = null;
  for (const [day, ms] of perDay) if (ms > 0 && (!bestDay || ms > bestDay.ms)) bestDay = { day, ms };
  // Each 7-day window ending on a day that was played.
  let bestWeek: Records["bestWeek"] = null;
  for (const end of perDay.keys()) {
    let ms = 0;
    const d = dateOf(end);
    for (let i = 0; i < 7; i++) {
      ms += perDay.get(dayOf(d)) ?? 0;
      d.setDate(d.getDate() - 1);
    }
    d.setDate(d.getDate() + 1);
    if (ms > 0 && (!bestWeek || ms > bestWeek.ms)) bestWeek = { from: dayOf(d), ms };
  }
  let mostClients: Records["mostClients"] = null;
  for (const p of peaks) if (p.clients > 0 && (!mostClients || p.clients > mostClients.clients)) mostClients = { day: p.day, clients: p.clients };
  const byHour = new Array<number>(24).fill(0);
  for (const c of cells) if (c.hour < 24) byHour[c.hour] += c.ms;
  const top = Math.max(...byHour);
  return { bestDay, bestWeek, mostClients, favouriteHour: top > 0 ? byHour.indexOf(top) : null };
}

export { dateOf };
