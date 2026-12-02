// Per-game playtime goals: minutes a day in one game, every account together, with a streak of
// days the goal was met. Kept on this PC (localStorage); the days come from `playtime_game_days`.
import type { GameDay } from "../../bindings/GameDay";

export type GameGoal = { placeId: number; minutes: number };
export type GoalProgress = {
  /** Time in the game today. */
  today: number;
  /** Days in a row the goal was met, up to today (or yesterday, while today isn't met yet). */
  streak: number;
  /** The longest such run in the days kept (90). */
  best: number;
  /** Of the last 7 days (today too), how many met it. */
  week: number;
};

export const MAX_GOALS = 8;
export const GOAL_MINUTES = [15, 30, 60, 90, 120, 180, 240] as const;

/** A YYYYMMDD number for a local date. */
const dayOf = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** The stored list, cleaned: known minutes, a game once, at most MAX_GOALS. */
export function parseGoals(text: string | null): GameGoal[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const out: GameGoal[] = [];
  for (const g of raw) {
    const placeId = Number(g?.placeId);
    const minutes = Number(g?.minutes);
    if (!Number.isSafeInteger(placeId) || placeId <= 0 || !Number.isFinite(minutes) || minutes < 1 || minutes > 1440) continue;
    if (out.some((x) => x.placeId === placeId)) continue;
    out.push({ placeId, minutes: Math.round(minutes) });
    if (out.length === MAX_GOALS) break;
  }
  return out;
}

/** How a goal is going, from the recorded days. Pure. */
export function progressOf(days: GameDay[], goal: GameGoal, now = new Date()): GoalProgress {
  const need = goal.minutes * 60_000;
  const per = new Map<number, number>();
  for (const d of days) if (d.placeId === goal.placeId) per.set(d.day, (per.get(d.day) ?? 0) + d.ms);
  const met = (day: number) => (per.get(day) ?? 0) >= need;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const today = per.get(dayOf(d)) ?? 0;
  let week = 0;
  for (let i = 0; i < 7; i++) {
    const x = new Date(d);
    x.setDate(x.getDate() - i);
    if (met(dayOf(x))) week++;
  }
  const walk = new Date(d);
  if (!met(dayOf(walk))) walk.setDate(walk.getDate() - 1);
  let streak = 0;
  while (met(dayOf(walk))) {
    streak++;
    walk.setDate(walk.getDate() - 1);
  }
  // Longest run: over the met days in date order, counting consecutive calendar days.
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const day of [...per.keys()].filter(met).sort((a, b) => a - b)) {
    const at = new Date(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100);
    const next = prev ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1) : null;
    run = next && dayOf(next) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = at;
  }
  return { today, streak, best, week };
}
