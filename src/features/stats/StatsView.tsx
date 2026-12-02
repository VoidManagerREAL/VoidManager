import "./stats.css";
import { useMemo, useState } from "react";
import { Select } from "../../ui/Field";
import { readStored, writeStored } from "../../ui/stored";
import { useQuery } from "@tanstack/react-query";
import { api, type AccountSummary, type Crash, type CrashKind } from "../../api";
import { useAccounts, useCrashes, useFavourites, useGame, useInstances } from "../../data";
import { NeedsAttention } from "./Attention";
import { WeekWrapped } from "./Wrapped";
import { WealthHistory } from "./Wealth";
import { GameGoals } from "./GameGoals";
import { Rhythm } from "./Rhythm";
import { endsByGame, type GameEnds } from "./endsByGame";
import { fmtDate, fmtNum, t } from "../../i18n";
import { accountName, Avatar } from "../accounts/shared";
import { CRASH_KINDS } from "../crashes/kinds";
import { isLive, uptime } from "../launch/Running";

const DAYS = 14;

/** A YYYYMMDD number for a local date. */
const dayOf = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();
const dateOf = (n: number) => new Date(Math.floor(n / 10_000), (Math.floor(n / 100) % 100) - 1, n % 100);
const hours = (ms: number) => uptime(0, ms);

/** Consecutive days with any playtime, up to today (or yesterday, when today has none yet). Pure. */
export function streak(played: Set<number>, today = new Date()): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!played.has(dayOf(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (played.has(dayOf(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Stats: what VoidManager has recorded on this PC, put together. Nothing is asked of Roblox but game names. */
export function StatsView() {
  const accounts = useAccounts().data ?? [];
  const instances = useInstances().data ?? [];
  const crashes = useCrashes().data ?? [];
  const favourites = useFavourites().data ?? [];
  const playtime = useQuery({ queryKey: ["playtime"], queryFn: api.playtimeList }).data ?? [];
  const days = useQuery({ queryKey: ["playtimeDays"], queryFn: api.playtimeDays }).data ?? [];
  const robux = useQuery({ queryKey: ["accountsRobux"], queryFn: api.accountsRobux, staleTime: 120_000 }).data;
  const [goal, setGoal] = useState(() => Number(readStored(GOAL_KEY)) || 0);

  const byAccount = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of playtime) m.set(r.accountId, (m.get(r.accountId) ?? 0) + r.ms);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [playtime]);
  const byGame = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of playtime) m.set(r.placeId, (m.get(r.placeId) ?? 0) + r.ms);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [playtime]);
  const allGames = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of playtime) if (r.placeId > 0) m.set(r.placeId, (m.get(r.placeId) ?? 0) + r.ms);
    return [...m].sort((a, b) => b[1] - a[1]).map(([p]) => p).slice(0, 30);
  }, [playtime]);
  const perDay = useMemo(() => {
    const m = new Map<number, number>();
    for (const d of days) m.set(d.day, (m.get(d.day) ?? 0) + d.ms);
    return m;
  }, [days]);
  const total = byAccount.reduce((s, [, ms]) => s + ms, 0);
  const live = instances.filter(isLive).length;
  const valid = accounts.filter((a) => a.status === "valid").length;
  const recent = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (DAYS - 1 - i));
    return { day: dayOf(d), ms: perDay.get(dayOf(d)) ?? 0 };
  });
  const most = Math.max(1, ...recent.map((r) => r.ms));
  // This week (the last 7 days) against the 7 before.
  const thisWeek = recent.slice(7).reduce((n, r) => n + r.ms, 0);
  const lastWeek = recent.slice(0, 7).reduce((n, r) => n + r.ms, 0);
  const run = streak(new Set([...perDay].filter(([, ms]) => ms > 0).map(([d]) => d)));
  const named = new Map(accounts.map((a) => [a.id, a]));

  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="stats-page">
        <header>
          <h1 className="page-title">{t("app.nav.stats")}</h1>
          <p className="page-sub">{t("stats.lead")}</p>
        </header>

        <div className="stats-tiles">
          <Tile label={t("stats.accounts")} value={`${fmtNum(valid)} / ${fmtNum(accounts.length)}`} />
          <Tile label={t("stats.running")} value={fmtNum(live)} />
          <Tile label={t("stats.totalPlaytime")} value={hours(total)} />
          <Tile label={t("stats.thisWeek")} value={hours(thisWeek)} hint={t("stats.vsLastWeek", { last: hours(lastWeek) })} />
          <Tile label={t("stats.streak")} value={fmtNum(run)} />
          <Tile label={t("stats.robux")} value={robux ? `R$ ${fmtNum(robux.reduce((n, [, r]) => n + r, 0))}` : "…"} />
        </div>

        <NeedsAttention accounts={accounts} crashes={crashes} favourites={favourites} />

        <WeekWrapped days={days} rows={playtime} crashes={crashes} accounts={accounts} />

        <WealthHistory accounts={accounts} />

        <Goal
          goal={goal}
          today={perDay.get(dayOf(new Date())) ?? 0}
          onGoal={(m) => {
            setGoal(m);
            writeStored(GOAL_KEY, String(m));
          }}
        />

        <GameGoals games={allGames} />

        <Rhythm days={days} />

        <section className="panel stats-section" aria-labelledby="stats-days">
          <h2 id="stats-days" className="section-title">{t("stats.lastDays", { n: DAYS })}</h2>
          <div className="stats-bars" role="list">
            {recent.map((r) => (
              <div key={r.day} role="listitem" className="stats-bar-col" title={`${fmtDate(dateOf(r.day), { weekday: "short", day: "numeric", month: "short" })}: ${hours(r.ms)}`}>
                <div className="stats-bar" style={{ blockSize: `${Math.max(r.ms ? 4 : 0, (r.ms / most) * 100)}%` }} />
                <span className="stats-bar-label">{fmtDate(dateOf(r.day), { day: "numeric" })}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="stats-two">
          <section className="panel stats-section" aria-labelledby="stats-games">
            <h2 id="stats-games" className="section-title">{t("stats.topGames")}</h2>
            {byGame.length === 0 ? <p className="stats-empty">{t("stats.nothingYet")}</p> : (
              <ol className="stats-rank">
                {byGame.map(([place, ms]) => <GameRow key={place} placeId={place} ms={ms} of={byGame[0][1]} />)}
              </ol>
            )}
          </section>
          <section className="panel stats-section" aria-labelledby="stats-board">
            <h2 id="stats-board" className="section-title">{t("stats.leaderboard")}</h2>
            {byAccount.length === 0 ? <p className="stats-empty">{t("stats.nothingYet")}</p> : (
              <ol className="stats-rank">
                {byAccount.slice(0, 10).map(([id, ms]) => <AccountRow key={id} account={named.get(id)} ms={ms} of={byAccount[0][1]} />)}
              </ol>
            )}
          </section>
        </div>

        <Ends crashes={crashes} />
      </div>
    </main>
  );
}

const GOAL_KEY = "voidmanager.playGoalMin";
const GOALS = [0, 30, 60, 120, 180, 240, 360, 480];

/** A daily playtime goal (this PC's own preference) and how far today is. */
function Goal({ goal, today, onGoal }: { goal: number; today: number; onGoal: (m: number) => void }) {
  const pct = goal ? Math.min(100, Math.round((today / (goal * 60_000)) * 100)) : 0;
  return (
    <section className="panel stats-section stats-goal" aria-labelledby="stats-goal">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 id="stats-goal" className="section-title flex-1">{t("stats.goal")}</h2>
        <Select<string>
          aria-label={t("stats.goal")}
          value={String(goal)}
          onChange={(v) => onGoal(Number(v))}
          options={GOALS.map((m) => ({ value: String(m), label: m ? hours(m * 60_000) : t("stats.noGoal") }))}
        />
      </div>
      {goal > 0 && (
        <>
          <div className="stats-goal-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("stats.goal")}>
            <span style={{ inlineSize: `${pct}%` }} data-done={pct >= 100 || undefined} />
          </div>
          <p className="text-[13px] text-fg-2">{pct >= 100 ? t("stats.goalDone", { played: hours(today) }) : t("stats.goalLeft", { played: hours(today), left: hours(goal * 60_000 - today) })}</p>
        </>
      )}
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="panel stats-tile">
      <span className="meta">{label}</span>
      <span className="stats-value">{value}</span>
      {hint && <span className="meta">{hint}</span>}
    </div>
  );
}

function Meter({ part, of }: { part: number; of: number }) {
  return <span className="stats-meter" aria-hidden="true"><span style={{ inlineSize: `${(part / Math.max(1, of)) * 100}%` }} /></span>;
}

function GameRow({ placeId, ms, of }: { placeId: number; ms: number; of: number }) {
  const game = useGame(placeId).data;
  return (
    <li className="stats-row">
      <span className="truncate flex-1 min-w-0">{game?.name ?? t("dashboard.place", { id: placeId })}</span>
      <Meter part={ms} of={of} />
      <span className="meta stats-num">{hours(ms)}</span>
    </li>
  );
}

function AccountRow({ account, ms, of }: { account?: AccountSummary; ms: number; of: number }) {
  return (
    <li className="stats-row">
      {account && <Avatar account={account} size={20} />}
      <span className="truncate flex-1 min-w-0">{account ? accountName(account) : t("stats.removedAccount")}</span>
      <Meter part={ms} of={of} />
      <span className="meta stats-num">{hours(ms)}</span>
    </li>
  );
}

/** One game's ends: its name, how many of each kind, and the reason Roblox gave most there. */
function GameEndsRow({ g }: { g: GameEnds }) {
  const game = useGame(g.placeId).data;
  const kinds = Object.entries(g.kinds)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${t(CRASH_KINDS[k as CrashKind])} ${fmtNum(n)}`)
    .join(" · ");
  return (
    <li className="stats-row items-start">
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="truncate">{game?.name ?? t("dashboard.place", { id: g.placeId })}</span>
        <span className="meta truncate">{kinds}</span>
        {g.topReason && <span className="meta truncate mono text-xs" title={g.topReason}>{g.topReason}</span>}
      </span>
      <span className="meta stats-num">{fmtNum(g.total)}</span>
    </li>
  );
}

/** How clients ended (from Crash history), and the reasons Roblox gave most. */
function Ends({ crashes }: { crashes: Crash[] }) {
  const kinds = new Map<CrashKind, number>();
  const reasons = new Map<string, number>();
  for (const c of crashes) {
    kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
    const r = c.reason?.trim();
    if (r) reasons.set(r, (reasons.get(r) ?? 0) + 1);
  }
  const top = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const most = Math.max(1, ...kinds.values());
  const games = endsByGame(crashes);
  return (
    <section className="panel stats-section" aria-labelledby="stats-ends">
      <h2 id="stats-ends" className="section-title">{t("stats.ends")}</h2>
      <p className="text-[13px] text-fg-2">{t("stats.endsLead", { n: crashes.length })}</p>
      {crashes.length === 0 ? <p className="stats-empty">{t("stats.noEnds")}</p> : (
        <div className="stats-two">
          <ol className="stats-rank">
            {[...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
              <li key={k} className="stats-row">
                <span className="truncate flex-1 min-w-0">{t(CRASH_KINDS[k])}</span>
                <Meter part={n} of={most} />
                <span className="meta stats-num">{fmtNum(n)}</span>
              </li>
            ))}
          </ol>
          <ol className="stats-rank">
            {top.map(([r, n]) => (
              <li key={r} className="stats-row">
                <span className="truncate flex-1 min-w-0 mono text-xs" title={r}>{r}</span>
                <span className="meta stats-num">×{fmtNum(n)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {games.length > 0 && (
        <>
          <h3 className="label text-fg-2 mt-2">{t("stats.endsByGame")}</h3>
          <ol className="stats-rank">
            {games.map((g) => <GameEndsRow key={g.placeId} g={g} />)}
          </ol>
        </>
      )}
    </section>
  );
}
