import { useQueries } from "@tanstack/react-query";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { api, type AccountSummary, type Crash, type PlaytimeDay, type PlaytimeRow } from "../../api";
import { qk } from "../../data";
import { fmtDate, fmtNum, t } from "../../i18n";
import { Button } from "../../ui/Button";
import { toast, toastError } from "../../ui/Toast";
import { uptime } from "../launch/Running";
import { accountName, Avatar } from "../accounts/shared";
import { wrapped } from "./wrapped";

const hours = (ms: number) => uptime(0, ms);
const dateOf = (day: number) => new Date(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100);

/** VoidManager Wrapped: the last 7 days in a few facts, and the same as text to paste into Discord. */
export function WeekWrapped({ days, rows, crashes, accounts }: { days: PlaytimeDay[]; rows: PlaytimeRow[]; crashes: Crash[]; accounts: AccountSummary[] }) {
  const w = wrapped(days, rows, crashes);
  const games = useQueries({
    queries: w.games.map((placeId) => ({ queryKey: qk.game(placeId), queryFn: () => api.gameInfo(placeId), staleTime: 10 * 60_000, retry: false })),
  });
  const named = new Map(accounts.map((a) => [a.id, a]));
  const gameName = (i: number) => games[i]?.data?.name ?? t("dashboard.place", { id: w.games[i]! });
  const diff = w.ms - w.lastMs;
  const trend =
    w.lastMs === 0 ? t("wrapped.noLastWeek") : Math.abs(diff) < 60_000 ? t("wrapped.same") : diff > 0 ? t("wrapped.more", { d: hours(diff) }) : t("wrapped.less", { d: hours(-diff) });
  const busiest = w.busiest ? t("wrapped.busiestValue", { day: fmtDate(dateOf(w.busiest.day), { weekday: "long" }), h: hours(w.busiest.ms) }) : "–";
  const top = w.topAccounts.map((x) => ({ ...x, a: named.get(x.accountId) }));

  function copy() {
    const lines = [
      t("wrapped.title"),
      `${t("wrapped.played", { h: hours(w.ms) })} ${trend}`,
      `${t("wrapped.days")}: ${w.daysPlayed}/7 · ${t("wrapped.busiest")}: ${busiest}`,
      top.length ? `${t("wrapped.topAlts")}: ${top.map((x) => `${x.a ? accountName(x.a) : "?"} (${hours(x.ms)})`).join(", ")}` : null,
      w.gameCount ? `${t("wrapped.games")}: ${w.games.map((_, i) => gameName(i)).join(", ")}` : null,
      `${t("wrapped.ends")}: ${fmtNum(w.ends)}`,
    ];
    writeText(lines.filter(Boolean).join("\n")).then(() => toast(t("wrapped.copied")), toastError);
  }

  return (
    <section className="panel stats-section wrapped" aria-labelledby="stats-wrapped">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 id="stats-wrapped" className="section-title flex-1">{t("wrapped.title")}</h2>
        <Button size="sm" variant="ghost" icon="copy" disabled={w.ms === 0} onClick={copy}>{t("wrapped.copy")}</Button>
      </div>
      {w.ms === 0 ? (
        <p className="stats-empty">{t("wrapped.empty")}</p>
      ) : (
        <>
          <p className="wrapped-lead">
            <span className="wrapped-big">{hours(w.ms)}</span>
            <span className="text-fg-2">{trend}</span>
          </p>
          <dl className="wrapped-facts">
            <div>
              <dt>{t("wrapped.days")}</dt>
              <dd>{w.daysPlayed}/7</dd>
            </div>
            <div>
              <dt>{t("wrapped.busiest")}</dt>
              <dd>{busiest}</dd>
            </div>
            <div>
              <dt>{t("wrapped.accountsUsed")}</dt>
              <dd>{fmtNum(w.accountsUsed)}</dd>
            </div>
            <div>
              <dt>{t("wrapped.ends")}</dt>
              <dd>{fmtNum(w.ends)}</dd>
            </div>
          </dl>
          <div className="wrapped-cols">
            <div className="flex flex-col gap-1.5 min-w-0">
              <h3 className="wrapped-h">{t("wrapped.topAlts")}</h3>
              <ol className="flex flex-col gap-1">
                {top.map((x, i) => (
                  <li key={x.accountId} className="flex items-center gap-2 min-w-0 text-[13px]">
                    <span className="wrapped-rank">{i + 1}</span>
                    {x.a && <Avatar account={x.a} size={20} />}
                    <span className="truncate flex-1 min-w-0">{x.a ? accountName(x.a) : t("stats.removedAccount")}</span>
                    <span className="meta stats-num">{hours(x.ms)}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <h3 className="wrapped-h">{t("wrapped.games")}</h3>
              {w.gameCount ? (
                <ol className="flex flex-col gap-1">
                  {w.games.map((placeId, i) => (
                    <li key={placeId} className="flex items-center gap-2 min-w-0 text-[13px]">
                      <span className="wrapped-rank">{i + 1}</span>
                      <span className="truncate flex-1 min-w-0">{gameName(i)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="stats-empty">–</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
