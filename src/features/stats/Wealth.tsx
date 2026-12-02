import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type AccountSummary } from "../../api";
import { fmtDate, fmtNum, t } from "../../i18n";
import { Segmented } from "../../ui/controls";
import { change, wealthSeries } from "./wealth";

const dateOf = (day: number) => new Date(Math.floor(day / 10_000), (Math.floor(day / 100) % 100) - 1, day % 100);
const W = 600;
const H = 140;

/** Robux (or limiteds RAP) across every account over the last 30 or 90 days. Each account counts at
 * its latest reading: VoidManager reads Robux when an account's details are opened, and RAP when its
 * limiteds are counted, so the line has steps where nothing was read. */
export function WealthHistory({ accounts }: { accounts: AccountSummary[] }) {
  const points = useQuery({ queryKey: ["wealthDays"], queryFn: api.wealthDays, staleTime: 60_000 }).data ?? [];
  const [days, setDays] = useState<30 | 90>(30);
  const [what, setWhat] = useState<"robux" | "rap">("robux");
  const rows = wealthSeries(points, new Set(accounts.map((a) => a.id)), days);
  const values = rows.map((r) => r[what]);
  const known = values.filter((v): v is number => v !== null);
  const ch = change(values);
  const max = Math.max(1, ...known);
  const min = Math.min(...known, max);
  const span = Math.max(1, max - min);
  const x = (i: number) => (i / Math.max(1, rows.length - 1)) * W;
  const y = (v: number) => H - 8 - ((v - min) / span) * (H - 16);
  // One path per run of known days (a gap before the first reading isn't drawn).
  const first = values.findIndex((v) => v !== null);
  const line = first < 0 ? "" : values.slice(first).map((v, i) => `${i ? "L" : "M"}${x(first + i).toFixed(1)},${y(v ?? min).toFixed(1)}`).join(" ");
  const area = line ? `${line} L${W},${H} L${x(first).toFixed(1)},${H} Z` : "";
  const label = what === "robux" ? t("wealth.robux") : t("wealth.rap");

  return (
    <section className="panel stats-section" aria-labelledby="stats-wealth">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 id="stats-wealth" className="section-title flex-1">{t("wealth.title")}</h2>
        <Segmented label={t("wealth.what")} value={what} options={[{ value: "robux", label: t("wealth.robux") }, { value: "rap", label: t("wealth.rap") }]} onChange={setWhat} />
        <Segmented label={t("wealth.range")} value={days} options={[{ value: 30, label: t("wealth.days", { n: 30 }) }, { value: 90, label: t("wealth.days", { n: 90 }) }]} onChange={setDays} />
      </div>
      {!known.length ? (
        <p className="stats-empty">{t(what === "robux" ? "wealth.emptyRobux" : "wealth.emptyRap")}</p>
      ) : (
        <>
          <p className="wrapped-lead">
            <span className="wrapped-big">R$ {fmtNum(known[known.length - 1]!)}</span>
            {ch && ch.to !== ch.from && (
              <span className={ch.to > ch.from ? "text-ok" : "text-attention"}>
                {ch.to > ch.from ? "+" : "−"}R$ {fmtNum(Math.abs(ch.to - ch.from))}
              </span>
            )}
          </p>
          <div className="wealth-chart">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t("wealth.aria", { what: label, from: fmtNum(ch?.from ?? known[0]!), to: fmtNum(known[known.length - 1]!), n: days })}>
              <path d={area} className="wealth-area" />
              <path d={line} className="wealth-line" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="wealth-y wealth-max">{fmtNum(max)}</span>
            <span className="wealth-y wealth-min">{fmtNum(min)}</span>
          </div>
          <div className="flex justify-between meta">
            <span>{fmtDate(dateOf(rows[0]!.day), { day: "numeric", month: "short" })}</span>
            <span>{fmtDate(dateOf(rows[rows.length - 1]!.day), { day: "numeric", month: "short" })}</span>
          </div>
          <p className="text-[12px] text-fg-3">{t("wealth.how")}</p>
        </>
      )}
    </section>
  );
}
