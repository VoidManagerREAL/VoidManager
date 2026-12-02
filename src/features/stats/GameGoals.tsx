import { useQueries, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../api";
import { qk, useGame } from "../../data";
import { fmtNum, t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Select } from "../../ui/Field";
import { readStored, writeStored } from "../../ui/stored";
import { uptime } from "../launch/Running";
import { GOAL_MINUTES, MAX_GOALS, parseGoals, progressOf, type GameGoal } from "./gameGoals";

const KEY = "voidmanager.gameGoals";
const hours = (ms: number) => uptime(0, ms);

/** Stats: a daily goal per game (every account together), with today's progress and a streak. Kept
 * on this PC. `games`: the played games to pick from, most played first. */
export function GameGoals({ games }: { games: number[] }) {
  const [goals, setGoals] = useState(() => parseGoals(readStored(KEY)));
  const days = useQuery({ queryKey: ["playtimeGameDays"], queryFn: api.playtimeGameDays, staleTime: 60_000 }).data ?? [];
  const free = games.filter((p) => !goals.some((g) => g.placeId === p));
  const [pick, setPick] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(60);
  const placeId = pick !== null && free.includes(pick) ? pick : (free[0] ?? null);
  const names = useQueries({
    queries: free.map((p) => ({ queryKey: qk.game(p), queryFn: () => api.gameInfo(p), staleTime: 10 * 60_000, retry: false })),
  });
  const save = (next: GameGoal[]) => {
    setGoals(next);
    writeStored(KEY, JSON.stringify(next));
  };

  return (
    <section className="panel stats-section" aria-labelledby="stats-game-goals">
      <div className="flex flex-col gap-0.5">
        <h2 id="stats-game-goals" className="section-title">{t("stats.gameGoals")}</h2>
        <p className="text-[13px] text-fg-2">{t("stats.gameGoalsHint")}</p>
      </div>
      {goals.length > 0 && (
        <ul className="flex flex-col gap-3">
          {goals.map((g) => (
            <GoalRow key={g.placeId} goal={g} days={days} onRemove={() => save(goals.filter((x) => x.placeId !== g.placeId))} />
          ))}
        </ul>
      )}
      {games.length === 0 ? (
        <p className="stats-empty">{t("stats.nothingYet")}</p>
      ) : (
        goals.length < MAX_GOALS &&
        placeId !== null && (
          <form
            className="flex items-center gap-2 flex-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              save([...goals, { placeId, minutes }]);
              setPick(null);
            }}
          >
            <Select<string>
              aria-label={t("stats.gameGoalGame")}
              value={String(placeId)}
              onChange={(v) => setPick(Number(v))}
              options={free.map((p, i) => ({ value: String(p), label: names[i]?.data?.name ?? t("dashboard.place", { id: p }) }))}
            />
            <Select<string>
              aria-label={t("stats.gameGoalMinutes")}
              value={String(minutes)}
              onChange={(v) => setMinutes(Number(v))}
              options={GOAL_MINUTES.map((m) => ({ value: String(m), label: t("stats.gameGoalPerDay", { time: hours(m * 60_000) }) }))}
            />
            <Button size="sm" type="submit">{t("stats.gameGoalAdd")}</Button>
          </form>
        )
      )}
    </section>
  );
}

function GoalRow({ goal, days, onRemove }: { goal: GameGoal; days: Parameters<typeof progressOf>[0]; onRemove: () => void }) {
  const name = useGame(goal.placeId).data?.name ?? t("dashboard.place", { id: goal.placeId });
  const p = progressOf(days, goal);
  const need = goal.minutes * 60_000;
  const pct = Math.min(100, Math.round((p.today / need) * 100));
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-medium truncate min-w-0 flex-1">{name}</span>
        <span className="meta flex-none">{t("stats.gameGoalStreak", { n: fmtNum(p.streak) })}</span>
        <IconButton icon="x" size="sm" label={t("stats.gameGoalRemove", { name })} onClick={onRemove} />
      </div>
      <div className="stats-goal-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={name}>
        <span style={{ inlineSize: `${pct}%` }} data-done={pct >= 100 || undefined} />
      </div>
      <p className="text-xs text-fg-2">
        {[
          pct >= 100 ? t("stats.goalDone", { played: hours(p.today) }) : t("stats.goalLeft", { played: hours(p.today), left: hours(need - p.today) }),
          t("stats.gameGoalWeek", { n: fmtNum(p.week) }),
          t("stats.gameGoalBest", { n: fmtNum(p.best) }),
        ].join(" · ")}
      </p>
    </li>
  );
}
