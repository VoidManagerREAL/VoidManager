import "../stats/stats.css";
import "./boost.css";
import { useEffect, useRef, useState } from "react";
import { api, type Settings, type SettingsPatch, type TrimAll } from "../../api";
import { useInstances, useMetrics, useSetSettings, useSettings, useSystemUsage } from "../../data";
import { fmtNum, t } from "../../i18n";
import { Button } from "../../ui/Button";
import { OffOrNumberField, Segmented, Switch } from "../../ui/controls";
import { Num } from "../../ui/motion";
import { toast, toastError } from "../../ui/Toast";
import { isRunning } from "../launch/Running";
import { PRESETS, presetOf, type Preset } from "./presets";

/** Two minutes of 2 s samples. */
const KEEP = 60;
const TRIM_EVERY = [0, 5, 10, 15, 30, 60];
const CAPS = [10, 15, 25, 35, 50];

const gb = (mb: number) => (mb >= 1024 ? `${fmtNum(mb / 1024, { maximumFractionDigits: 1 })} GB` : `${fmtNum(Math.round(mb))} MB`);

/** Boost: what the clients use right now, and the RAM trimmer and CPU limiter that free it up. */
export function BoostView() {
  const settings = useSettings().data;
  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="stats-page">
        <header>
          <h1 className="page-title">{t("app.nav.boost")}</h1>
          <p className="page-sub">{t("boost.hint")}</p>
        </header>
        <Live />
        {settings && <Presets s={settings} />}
        <div className="boost-cols">
          {settings && <RamTrimmer s={settings} />}
          {settings && <CpuLimiter s={settings} />}
          <CacheCleaner />
          {settings && <NightMode s={settings} />}
        </div>
      </div>
    </main>
  );
}

/** The clients' memory and CPU together, with two minutes of each as a line, and the PC's. */
function Live() {
  const metrics = useMetrics().data ?? [];
  const system = useSystemUsage(true).data;
  const running = (useInstances().data ?? []).filter(isRunning).length;
  const mem = metrics.reduce((n, m) => n + m.memoryMb, 0);
  const cpu = metrics.reduce((n, m) => n + (m.cpuPct ?? 0), 0);
  const [hist, setHist] = useState<{ mem: number[]; cpu: number[] }>({ mem: [], cpu: [] });
  const stamp = useRef(0);
  const at = useMetrics().dataUpdatedAt;
  useEffect(() => {
    if (!at || at === stamp.current) return;
    stamp.current = at;
    setHist((h) => ({ mem: [...h.mem, mem].slice(-KEEP), cpu: [...h.cpu, cpu].slice(-KEEP) }));
  }, [at, mem, cpu]);
  return (
    <section className="boost-live" aria-label={t("boost.liveLabel")}>
      <Gauge label={t("boost.clientsRam")} value={<Num value={mem} format={gb} />} line={hist.mem} sub={t("boost.clientsN", { n: running })} />
      <Gauge label={t("boost.clientsCpu")} value={<Num value={cpu} format={(v) => `${fmtNum(Math.round(v))}%`} />} line={hist.cpu} max={100} />
      <Gauge
        label={t("boost.pcRam")}
        value={system ? gb(system.memUsedMb) : "—"}
        sub={system ? t("boost.ofTotal", { total: gb(system.memTotalMb) }) : undefined}
        fill={system ? system.memUsedMb / system.memTotalMb : undefined}
      />
      <Gauge label={t("boost.pcCpu")} value={system?.cpuPct == null ? "—" : `${fmtNum(Math.round(system.cpuPct))}%`} fill={system?.cpuPct == null ? undefined : system.cpuPct / 100} />
    </section>
  );
}

function Gauge({ label, value, sub, line, max, fill }: { label: string; value: React.ReactNode; sub?: string; line?: number[]; max?: number; fill?: number }) {
  return (
    <div className="panel boost-gauge">
      <span className="boost-gauge-label">{label}</span>
      <span className="boost-gauge-value">{value}</span>
      {sub && <span className="meta">{sub}</span>}
      {line && <Spark points={line} max={max} />}
      {fill !== undefined && (
        <span className="boost-meter" aria-hidden="true">
          <i style={{ scale: `${Math.min(1, Math.max(0, fill))} 1` }} data-high={fill > 0.85 || undefined} />
        </span>
      )}
    </div>
  );
}

/** A small filled line of the last samples. */
function Spark({ points, max }: { points: number[]; max?: number }) {
  if (points.length < 2) return <svg className="boost-spark" aria-hidden="true" />;
  const top = Math.max(max ?? 0, ...points, 1);
  const w = 100;
  const h = 28;
  const xy = points.map((p, i) => [(i / (KEEP - 1)) * w, h - (p / top) * (h - 2) - 1] as const);
  const start = w - xy[xy.length - 1]![0];
  const path = xy.map(([x, y], i) => `${i ? "L" : "M"}${(x + start).toFixed(2)} ${y.toFixed(2)}`).join(" ");
  return (
    <svg className="boost-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${path} L${w} ${h} L${(xy[0]![0] + start).toFixed(2)} ${h} Z`} className="boost-spark-fill" />
      <path d={path} className="boost-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** One click to set the trimmer and limiter together. */
function Presets({ s }: { s: Settings }) {
  const set = useSetSettings();
  const now = presetOf(s);
  const pick = (p: Preset) => set.mutate(PRESETS[p](s));
  return (
    <section className="panel stats-section" aria-labelledby="boost-presets">
      <div className="flex flex-col gap-0.5">
        <h2 id="boost-presets" className="section-title">{t("boost.presets")}</h2>
        <p className="text-[13px] text-fg-2">{t("boost.presetsHint")}</p>
      </div>
      <div className="boost-presets">
        {(["max", "balanced", "off"] as const).map((p) => (
          <button key={p} type="button" className="pick boost-preset" aria-pressed={now === p} onClick={() => pick(p)}>
            <b>{t(`boost.preset.${p}`)}</b>
            <span className="meta">{t(`boost.preset.${p}Hint`)}</span>
          </button>
        ))}
      </div>
      {now === "custom" && <p className="meta">{t("boost.presetCustom")}</p>}
    </section>
  );
}

/** Trim now, and trim on a timer. */
function RamTrimmer({ s }: { s: Settings }) {
  const set = useSetSettings();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<TrimAll | null>(null);
  const running = (useInstances().data ?? []).filter(isRunning).length;
  const trim = async () => {
    setBusy(true);
    try {
      setLast(await api.instancesTrimAll());
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const freed = last ? Math.max(0, last.beforeMb - last.afterMb) : 0;
  return (
    <section className="panel stats-section" aria-labelledby="boost-ram">
      <div className="flex flex-col gap-0.5">
        <h2 id="boost-ram" className="section-title">{t("boost.ram")}</h2>
        <p className="text-[13px] text-fg-2">{t("boost.ramHint")}</p>
      </div>
      <div className="boost-trim">
        <Button variant="primary" size="lg" icon="bolt" busy={busy} disabled={running === 0} onClick={() => void trim()}>
          {t("boost.trimNow")}
        </Button>
        <p className="text-[13px]" aria-live="polite">
          {running === 0 ? (
            <span className="text-fg-3">{t("boost.noClients")}</span>
          ) : last ? (
            <>
              <b className="boost-freed">
                <Num value={freed} format={gb} />
              </b>{" "}
              <span className="text-fg-2">{t("boost.freedFrom", { n: last.clients })}</span>
            </>
          ) : null}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">{t("boost.autoTrim")}</span>
        <Segmented
          label={t("boost.autoTrim")}
          value={s.trimEveryMin}
          options={TRIM_EVERY.map((m) => ({ value: m, label: m === 0 ? t("boost.off") : t("boost.everyMin", { n: m }) }))}
          onChange={(trimEveryMin) => set.mutate({ trimEveryMin })}
        />
      </div>
      <Row label={t("boost.trimAbove")} hint={t("boost.trimAboveHint")}>
        <OffOrNumberField
          label={t("boost.trimAbove")}
          value={s.trimAboveMb}
          range={{ min: 100, max: 8000, on: 350 }}
          unit={t("boost.mb")}
          short="MB"
          onCommit={(trimAboveMb) => set.mutate({ trimAboveMb })}
        />
      </Row>
      <p className="meta">{t("boost.ramNote")}</p>
    </section>
  );
}

/** Background clients capped, the CPU shared out, cores spread. */
function CpuLimiter({ s }: { s: Settings }) {
  const set = useSetSettings();
  const bg = s.adaptive.background;
  const patch = (p: SettingsPatch) => set.mutate(p);
  return (
    <section className="panel stats-section" aria-labelledby="boost-cpu">
      <div className="flex flex-col gap-0.5">
        <h2 id="boost-cpu" className="section-title">{t("boost.cpu")}</h2>
        <p className="text-[13px] text-fg-2">{t("boost.cpuHint")}</p>
      </div>
      <Row label={t("boost.background")} hint={t("boost.backgroundHint")}>
        <Switch label={t("boost.background")} checked={s.adaptive.enabled} onChange={(enabled) => patch({ adaptive: { ...s.adaptive, enabled } })} />
      </Row>
      {s.adaptive.enabled && (
        <div className="flex flex-col gap-2 ps-1">
          <Segmented
            label={t("boost.cap")}
            value={bg.cpuCap ?? 0}
            options={[...CAPS.map((c) => ({ value: c, label: `${c}%` })), { value: 0, label: t("boost.noCap") }]}
            onChange={(c) => patch({ adaptive: { ...s.adaptive, background: { ...bg, cpuCap: c || null } } })}
          />
          <Row label={t("boost.eco")} hint={t("boost.ecoHint")}>
            <Switch label={t("boost.eco")} checked={bg.eco} onChange={(eco) => patch({ adaptive: { ...s.adaptive, background: { ...bg, eco } } })} />
          </Row>
        </div>
      )}
      <Row label={t("boost.fair")} hint={t("boost.fairHint")}>
        <Switch label={t("boost.fair")} checked={s.fairCap} onChange={(fairCap) => patch({ fairCap })} />
      </Row>
      <Row label={t("boost.spread")} hint={t("boost.spreadHint")}>
        <Switch label={t("boost.spread")} checked={s.autoSpread} onChange={(autoSpread) => patch({ autoSpread })} />
      </Row>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-[13px] font-medium" aria-hidden="true">{label}</span>
        <span className="text-xs text-fg-3">{hint}</span>
      </div>
      {children}
    </div>
  );
}

const mb = (b: number) => fmtNum(Math.round(b / 1_048_576));

/** Roblox's cache cleaner: what Roblox downloads and rebuilds by itself, freed in one go. */
function CacheCleaner() {
  const [size, setSize] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);
  const running = (useInstances().data ?? []).some(isRunning);
  useEffect(() => {
    void api.robloxCacheSize().then(setSize, () => setSize(null));
  }, []);
  const clean = async () => {
    setBusy(true);
    try {
      const [freed] = await api.robloxCacheClean();
      toast(t("boost.cacheFreed", { mb: mb(freed) }));
      setSize(await api.robloxCacheSize());
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel stats-section" aria-labelledby="boost-cache">
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <h2 id="boost-cache" className="section-title">{t("boost.cache")}</h2>
          <p className="text-[13px] text-fg-2">{size ? t("boost.cacheSize", { mb: mb(size[0]), files: fmtNum(size[1]) }) : t("boost.cacheHint")}</p>
        </div>
        <Button size="md" icon="trash" busy={busy} disabled={!size || size[1] === 0} onClick={() => void clean()}>
          {t("boost.cacheClean")}
        </Button>
      </div>
      <p className="meta">{running ? t("boost.cacheRunning") : t("boost.cacheHint")}</p>
    </section>
  );
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mins = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Night mode: quiet hours when every client is muted and out of the way. */
function NightMode({ s }: { s: Settings }) {
  const set = useSetSettings();
  const n = s.night;
  const save = (p: Partial<Settings["night"]>) => set.mutate({ night: { ...n, ...p } });
  return (
    <section className="panel stats-section" aria-labelledby="boost-night">
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <h2 id="boost-night" className="section-title">{t("boost.night")}</h2>
          <p className="text-[13px] text-fg-2">{t("boost.nightHint")}</p>
        </div>
        <Switch label={t("boost.night")} checked={n.enabled} onChange={(enabled) => save({ enabled })} />
      </div>
      {n.enabled && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <label className="flex items-center gap-2">
            {t("boost.nightFrom")}
            <input type="time" className="field w-28" value={hhmm(n.fromMin)} onChange={(e) => e.target.value && save({ fromMin: mins(e.target.value) })} />
          </label>
          <label className="flex items-center gap-2">
            {t("boost.nightTo")}
            <input type="time" className="field w-28" value={hhmm(n.toMin)} onChange={(e) => e.target.value && save({ toMin: mins(e.target.value) })} />
          </label>
          <label className="flex items-center gap-2">
            <Switch label={t("boost.nightMute")} checked={n.mute} onChange={(mute) => save({ mute })} />
            {t("boost.nightMute")}
          </label>
          <label className="flex items-center gap-2">
            <Switch label={t("boost.nightMinimize")} checked={n.minimize} onChange={(minimize) => save({ minimize })} />
            {t("boost.nightMinimize")}
          </label>
        </div>
      )}
    </section>
  );
}
