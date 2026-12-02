import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, type Settings, type SettingsPatch } from "../api";
import { qk } from "../data";
import { t } from "../i18n";
import { PRESETS } from "../features/performance/presets";
import { json, readStored, writeStored } from "../ui/stored";
import { toast, toastError } from "../ui/Toast";

/** Battery mode (this PC's own choice): unplugged, VoidManager switches to the Max alts preset; plugged in
 * again, it puts back what was there. What it changed is kept, so a restart on battery still knows. */
const ON_KEY = "voidmanager.batteryMode";
const SAVED_KEY = "voidmanager.batteryModeSaved";

export const batteryModeOn = () => readStored(ON_KEY) === "1";
export function setBatteryMode(on: boolean) {
  writeStored(ON_KEY, on ? "1" : null);
}

type Patch = SettingsPatch;
const maxAlts = () => {
  const { previewFps: _, ...patch } = PRESETS.find((p) => p.id === "maxAlts")!.profile;
  return patch as Patch;
};

/** The settings the preset would change, as they are now (to put back later; pure). */
export function snapshot(settings: Settings, patch: Patch): Patch {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) out[k] = (settings as unknown as Record<string, unknown>)[k];
  return out as Patch;
}

/** Checks the power every minute while Battery mode is on (the vault open, settings loaded). */
export function useBatteryMode(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      const saved = json(readStored(SAVED_KEY)) as Patch | null;
      if (!batteryModeOn() && !saved) return;
      busy = true;
      try {
        const onBattery = batteryModeOn() && (await api.powerOnBattery());
        const settings = qc.getQueryData<Settings>(qk.settings) ?? (await api.settingsGet());
        if (onBattery && !saved) {
          const patch = maxAlts();
          writeStored(SAVED_KEY, JSON.stringify(snapshot(settings, patch)));
          qc.setQueryData(qk.settings, await api.settingsSet(patch));
          toast(t("battery.switched"));
        } else if (!onBattery && saved) {
          qc.setQueryData(qk.settings, await api.settingsSet(saved));
          writeStored(SAVED_KEY, null);
          toast(t("battery.restored"));
        }
      } catch (e) {
        toastError(e);
      } finally {
        busy = false;
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 60_000);
    return () => window.clearInterval(id);
  }, [enabled, qc]);
}
