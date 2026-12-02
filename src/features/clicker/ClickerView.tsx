import "./clicker.css";
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, type Clicker, type ClickerState } from "../../api";
import { useSetSettings, useSettings } from "../../data";
import { fmtNum, t } from "../../i18n";
import { Button } from "../../ui/Button";
import { NumberField, Segmented, Switch } from "../../ui/controls";
import { HotkeyField } from "../../ui/HotkeyField";
import { Kbd } from "../../ui/Bits";
import { toastError } from "../../ui/Toast";

/** The clicker's on/off and count, kept fresh by clicker://changed. */
function useClickerState(): ClickerState {
  const [state, setState] = useState<ClickerState>({ on: false, clicks: 0 });
  useEffect(() => {
    void api.clickerState().then(setState).catch(() => {});
    const off = listen<ClickerState>("clicker://changed", (e) => setState(e.payload));
    return () => void off.then((f) => f());
  }, []);
  return state;
}

const PICK_S = 3;

/** The auto clicker: how often, which button, how many times, where, and its key. */
export function ClickerView() {
  const c = useSettings().data?.clicker;
  const set = useSetSettings();
  const state = useClickerState();
  const [picking, setPicking] = useState(0);
  const pickTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearInterval(pickTimer.current), []);
  if (!c) return <main className="scroll flex-1 min-w-0 page" />;
  const save = async (patch: Partial<Clicker>) => {
    await set.mutateAsync({ clicker: { ...c, ...patch } }).catch((e) => {
      toastError(e);
      throw e;
    });
    // A running clicker reads its settings when it starts: start it again with the new ones.
    if (state.on && !("hotkey" in patch)) {
      await api.clickerStop();
      await api.clickerStart().catch(toastError);
    }
  };
  const parts = split(c.intervalMs);
  const setPart = (unit: keyof typeof parts, n: number) => {
    const next = { ...parts, [unit]: n };
    const ms = next.h * 3_600_000 + next.m * 60_000 + next.s * 1000 + next.ms;
    void save({ intervalMs: Math.max(1, Math.min(3_600_000, ms)) }).catch(() => {});
  };
  const perSecond = (1000 / c.intervalMs) * (c.double ? 2 : 1);
  const pick = () => {
    let left = PICK_S;
    setPicking(left);
    clearInterval(pickTimer.current);
    pickTimer.current = window.setInterval(async () => {
      left -= 1;
      setPicking(left);
      if (left > 0) return;
      clearInterval(pickTimer.current);
      const at = await api.cursorPosition().catch(() => null);
      if (at) void save({ point: at }).catch(() => {});
    }, 1000);
  };
  const toggle = () => void (state.on ? api.clickerStop() : api.clickerStart()).catch(toastError);
  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="clicker-page">
        <header className="flex flex-col gap-1">
          <h1 className="page-title">{t("clicker.title")}</h1>
          <p className="page-sub">{t("clicker.sub")}</p>
        </header>

        <section className="panel clicker-hero" data-on={state.on || undefined}>
          <div className="clicker-orb" aria-hidden="true">
            <span className="clicker-orb-core" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="clicker-status" aria-live="polite">{state.on ? t("clicker.on") : t("clicker.off")}</span>
            <span className="clicker-count">{t("clicker.clicks", { count: state.clicks, n: fmtNum(state.clicks) })}</span>
            <span className="meta">{t("clicker.rate", { n: fmtNum(Math.round(perSecond * 10) / 10) })}</span>
          </div>
          <Button variant={state.on ? "secondary" : "primary"} icon={state.on ? "stop" : "cursor"} className="clicker-go" onClick={toggle}>
            <span>{state.on ? t("clicker.stop") : t("clicker.start")}</span>
            {c.hotkey && <Kbd keys={c.hotkey} />}
          </Button>
        </section>

        <div className="clicker-grid">
          <section className="panel clicker-card">
            <h2 className="clicker-h">{t("clicker.every")}</h2>
            <div className="clicker-interval">
              <NumberField name={t("clicker.hours")} unit={t("clicker.hours")} short="h" min={0} max={1} value={parts.h} onCommit={(n) => setPart("h", n)} className="w-16" />
              <NumberField name={t("clicker.minutes")} unit={t("clicker.minutes")} short="m" min={0} max={59} value={parts.m} onCommit={(n) => setPart("m", n)} className="w-16" />
              <NumberField name={t("clicker.seconds")} unit={t("clicker.seconds")} short="s" min={0} max={59} value={parts.s} onCommit={(n) => setPart("s", n)} className="w-16" />
              <NumberField name={t("clicker.millis")} unit={t("clicker.millis")} short="ms" min={0} max={999} value={parts.ms} onCommit={(n) => setPart("ms", n)} className="w-20" />
            </div>
          </section>

          <section className="panel clicker-card">
            <h2 className="clicker-h">{t("clicker.click")}</h2>
            <div className="flex flex-wrap gap-2">
              <Segmented
                label={t("clicker.button")}
                value={c.button}
                options={(["left", "right", "middle"] as const).map((b) => ({ value: b, label: t(`clicker.button.${b}`) }))}
                onChange={(button) => void save({ button }).catch(() => {})}
              />
              <Segmented
                label={t("clicker.type")}
                value={c.double ? "double" : "single"}
                options={[
                  { value: "single", label: t("clicker.single") },
                  { value: "double", label: t("clicker.double") },
                ]}
                onChange={(v) => void save({ double: v === "double" }).catch(() => {})}
              />
            </div>
          </section>

          <section className="panel clicker-card">
            <h2 className="clicker-h">{t("clicker.repeat")}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label={t("clicker.repeat")}
                value={c.count === 0 ? "forever" : "count"}
                options={[
                  { value: "forever", label: t("clicker.untilStopped") },
                  { value: "count", label: t("clicker.aNumber") },
                ]}
                onChange={(v) => void save({ count: v === "forever" ? 0 : 100 }).catch(() => {})}
              />
              {c.count > 0 && <NumberField name={t("clicker.times")} unit={t("clicker.times")} short={t("clicker.timesShort")} min={1} max={1_000_000} value={c.count} onCommit={(count) => void save({ count }).catch(() => {})} className="w-28" />}
            </div>
          </section>

          <section className="panel clicker-card">
            <h2 className="clicker-h">{t("clicker.where")}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label={t("clicker.where")}
                value={c.point ? "spot" : "pointer"}
                options={[
                  { value: "pointer", label: t("clicker.pointer") },
                  { value: "spot", label: t("clicker.spot") },
                ]}
                onChange={(v) => (v === "pointer" ? void save({ point: null }).catch(() => {}) : pick())}
              />
              {(c.point || picking > 0) && (
                <Button size="md" icon="target" onClick={pick} disabled={picking > 0}>
                  {picking > 0 ? t("clicker.picking", { n: picking }) : t("clicker.pickAgain")}
                </Button>
              )}
              {c.point && picking === 0 && <span className="meta mono">{t("clicker.spotAt", { x: c.point[0], y: c.point[1] })}</span>}
            </div>
          </section>
        </div>

        <section className="panel clicker-rows">
          <div className="clicker-row">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-medium">{t("clicker.robloxOnly")}</span>
              <span className="text-xs text-fg-3">{t("clicker.robloxOnlyHint")}</span>
            </div>
            <Switch label={t("clicker.robloxOnly")} checked={c.robloxOnly} onChange={(robloxOnly) => void save({ robloxOnly }).catch(() => {})} />
          </div>
          <div className="clicker-row">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-medium">{t("clicker.key")}</span>
              <span className="text-xs text-fg-3">{t("clicker.keyHint")}</span>
            </div>
            <HotkeyField label={t("clicker.key")} value={c.hotkey} onCommit={(hotkey) => save({ hotkey })} />
          </div>
          <div className="clicker-row">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-medium">{t("clicker.mode")}</span>
              <span className="text-xs text-fg-3">{c.hold ? t("clicker.holdHint") : t("clicker.toggleHint")}</span>
            </div>
            <Segmented
              label={t("clicker.mode")}
              value={c.hold ? "hold" : "toggle"}
              options={[
                { value: "toggle", label: t("clicker.toggle") },
                { value: "hold", label: t("clicker.hold") },
              ]}
              onChange={(v) => void save({ hold: v === "hold" }).catch(() => {})}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

/** An interval in hours, minutes, seconds and milliseconds. */
function split(ms: number) {
  return { h: Math.floor(ms / 3_600_000), m: Math.floor((ms % 3_600_000) / 60_000), s: Math.floor((ms % 60_000) / 1000), ms: ms % 1000 };
}
