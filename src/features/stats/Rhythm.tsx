import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { fmtDate, fmtNum, t } from "../../i18n";
import { Segmented } from "../../ui/controls";
import { uptime } from "../launch/Running";
import { dateOf, grid, records } from "./rhythm";

const RANGES = [7, 28, 90] as const;
const hours = (ms: number) => uptime(0, ms);
const day = (d: number) => fmtDate(dateOf(d), { day: "numeric", month: "short" });

/** Stats › Rhythm: when you play (weekday × hour), the most clients at once each day, and records. */
export function Rhythm({ days }: { days: { day: number; ms: number }[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(28);
  const data = useQuery({ queryKey: ["statsRhythm", range], queryFn: () => api.statsRhythm(range), staleTime: 60_000 }).data;
  const { rows, max } = grid(data?.hours ?? []);
  const rec = records(days, data?.peaks ?? [], data?.hours ?? []);
  // Monday first, in this language.
  const weekdays = Array.from({ length: 7 }, (_, i) => fmtDate(new Date(2026, 10, 30 + i), { weekday: "short" }));
  const peaks = (data?.peaks ?? []).slice(-30);
  const top = Math.max(1, ...peaks.map((p) => p.clients));
  return (
    <section className="panel stats-section" aria-labelledby="stats-rhythm">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <h2 id="stats-rhythm" className="section-title">{t("rhythm.title")}</h2>
          <p className="text-[13px] text-fg-2">{t("rhythm.hint")}</p>
        </div>
        <Segmented label={t("rhythm.range")} value={String(range)} onChange={(v) => setRange(Number(v) as (typeof RANGES)[number])} options={RANGES.map((r) => ({ value: String(r), label: t("rhythm.days", { n: r }) }))} />
      </div>
      {max === 0 ? (
        <p className="stats-empty">{t("rhythm.none")}</p>
      ) : (
        <div className="rhythm-grid" role="table" aria-label={t("rhythm.title")}>
          <div role="row" className="contents">
            <span role="columnheader" />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} role="columnheader" className="rhythm-hour">{h % 3 === 0 ? String(h).padStart(2, "0") : ""}</span>
            ))}
          </div>
          {rows.map((row, w) => (
            <div key={w} role="row" className="contents">
              <span role="rowheader" className="rhythm-day">{weekdays[w]}</span>
              {row.map((ms, h) => (
                <span
                  key={h}
                  role="cell"
                  className="rhythm-cell"
                  style={{ opacity: ms ? 0.18 + 0.82 * (ms / max) : 1 }}
                  data-empty={ms ? undefined : ""}
                  title={`${weekdays[w]} ${String(h).padStart(2, "0")}:00 · ${hours(ms)}`}
                  aria-label={`${weekdays[w]} ${h}:00, ${hours(ms)}`}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      {peaks.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="auto-label">{t("rhythm.peaks")}</span>
          <div className="rhythm-peaks" role="img" aria-label={t("rhythm.peaksLabel", { n: fmtNum(rec.mostClients?.clients ?? 0) })}>
            {peaks.map((p) => (
              <span key={p.day} className="rhythm-peak" style={{ blockSize: `${(p.clients / top) * 100}%` }} title={`${day(p.day)} · ${fmtNum(p.clients)}`} />
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
        <Record label={t("rhythm.bestDay")} value={rec.bestDay ? hours(rec.bestDay.ms) : "–"} sub={rec.bestDay ? day(rec.bestDay.day) : ""} />
        <Record label={t("rhythm.bestWeek")} value={rec.bestWeek ? hours(rec.bestWeek.ms) : "–"} sub={rec.bestWeek ? t("rhythm.from", { day: day(rec.bestWeek.from) }) : ""} />
        <Record label={t("rhythm.mostClients")} value={rec.mostClients ? fmtNum(rec.mostClients.clients) : "–"} sub={rec.mostClients ? day(rec.mostClients.day) : ""} />
        <Record label={t("rhythm.favouriteHour")} value={rec.favouriteHour === null ? "–" : `${String(rec.favouriteHour).padStart(2, "0")}:00`} sub="" />
      </div>
    </section>
  );
}

function Record({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-surface-2 px-3 py-2.5">
      <span className="text-xs text-fg-2">{label}</span>
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      {sub && <span className="text-xs text-fg-3">{sub}</span>}
    </div>
  );
}
