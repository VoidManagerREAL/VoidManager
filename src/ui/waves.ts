import { useSyncExternalStore } from "react";
import { signal } from "./signal";
import { readStored, writeStored } from "./stored";

// The waves behind the app (WaveField), chosen on this PC: moving (the default), still, or off;
// and how tall they rise. Kept in localStorage; the Animations setting can still stop the motion.
export type WaveMode = "moving" | "still" | "off";
export type WaveHeight = "low" | "medium" | "high";
export type WaveSpeed = "slow" | "normal" | "fast";
/** "nebula": drifting violet clouds and twinkling stars behind the waves; "waves": the waves alone. */
export type WaveStyle = "nebula" | "waves";
const MODE = "voidmanager.waves";
const HEIGHT = "voidmanager.waveHeight";
const SPEED = "voidmanager.waveSpeed";
const STYLE = "voidmanager.waveStyle";

const { subscribe, notify } = signal();
const readMode = (): WaveMode => {
  const v = readStored(MODE);
  return v === "still" || v === "off" ? v : "moving";
};
const readHeight = (): WaveHeight => {
  const v = readStored(HEIGHT);
  return v === "low" || v === "high" ? v : "medium";
};
const readSpeed = (): WaveSpeed => {
  const v = readStored(SPEED);
  return v === "slow" || v === "fast" ? v : "normal";
};
let mode = readMode();
let height = readHeight();
let speed = readSpeed();
let style: WaveStyle = readStored(STYLE) === "waves" ? "waves" : "nebula";

export function setWaveStyle(next: WaveStyle) {
  style = next;
  writeStored(STYLE, next === "nebula" ? null : next);
  notify();
}
export const useWaveStyle = () => useSyncExternalStore(subscribe, () => style, () => "nebula" as WaveStyle);

export function setWaveMode(next: WaveMode) {
  mode = next;
  writeStored(MODE, next === "moving" ? null : next);
  notify();
}
export function setWaveHeight(next: WaveHeight) {
  height = next;
  writeStored(HEIGHT, next === "medium" ? null : next);
  notify();
}
export function setWaveSpeed(next: WaveSpeed) {
  speed = next;
  writeStored(SPEED, next === "normal" ? null : next);
  notify();
}
export const waveMode = () => mode;
/** How fast the waves drift, as a multiple of the normal pace (read every frame). */
export const waveSpeed = () => PACE[speed];
export const useWaveSpeed = () => useSyncExternalStore(subscribe, () => speed, () => "normal" as WaveSpeed);
export const useWaveMode = () => useSyncExternalStore(subscribe, () => mode, () => "moving" as WaveMode);
export const useWaveHeight = () => useSyncExternalStore(subscribe, () => height, () => "medium" as WaveHeight);

/** One wave layer's crest height (px) at `x`: two sines of different length, drifting at `t` s. */
export function crest(x: number, t: number, layer: number, w: number, h: number, rise: number): number {
  const base = h * (0.7 + layer * 0.06);
  const amp = h * rise * (0.045 + layer * 0.012);
  const k1 = (Math.PI * 2) / (w * (0.95 + layer * 0.32));
  const k2 = (Math.PI * 2) / (w * (0.42 + layer * 0.11));
  const s1 = 0.22 + layer * 0.07;
  const s2 = 0.13 + layer * 0.05;
  return base + amp * Math.sin(x * k1 + t * s1 + layer * 1.7) + amp * 0.35 * Math.sin(x * k2 - t * s2 + layer * 2.9);
}

export const RISE: Record<WaveHeight, number> = { low: 0.6, medium: 1, high: 1.5 };

export const PACE: Record<WaveSpeed, number> = { slow: 0.5, normal: 1, fast: 2.2 };
