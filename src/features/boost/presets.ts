// Boost's one-click presets: the RAM trimmer and CPU limiter set together. Pure, for
// scripts/test-boost.mjs.
import type { Settings } from "../../bindings/Settings";
import type { SettingsPatch } from "../../bindings/SettingsPatch";

export type Preset = "max" | "balanced" | "off";

type Shape = { trim: number; adaptive: boolean; cap: number | null; eco: boolean; fair: boolean; spread: boolean };
const SHAPES: Record<Preset, Shape> = {
  // As many clients as fit: background ones get little, memory is trimmed often.
  max: { trim: 5, adaptive: true, cap: 15, eco: true, fair: true, spread: true },
  // Background clients slowed down, memory trimmed now and then.
  balanced: { trim: 15, adaptive: true, cap: 35, eco: true, fair: false, spread: false },
  // Roblox as it comes.
  off: { trim: 0, adaptive: false, cap: 25, eco: true, fair: false, spread: false },
};

/** The settings a preset sets (the rest of the background limits are kept). */
export const PRESETS: Record<Preset, (s: Settings) => SettingsPatch> = Object.fromEntries(
  (Object.keys(SHAPES) as Preset[]).map((p) => {
    const x = SHAPES[p];
    return [
      p,
      (s: Settings): SettingsPatch => ({
        trimEveryMin: x.trim,
        fairCap: x.fair,
        autoSpread: x.spread,
        adaptive: { enabled: x.adaptive, background: { ...s.adaptive.background, cpuCap: x.cap, eco: x.eco } },
      }),
    ];
  }),
) as Record<Preset, (s: Settings) => SettingsPatch>;

/** The preset the settings match, or "custom". "Off" only needs the trimmer and limiter off. */
export function presetOf(s: Settings): Preset | "custom" {
  const bg = s.adaptive.background;
  if (!s.adaptive.enabled && s.trimEveryMin === 0 && !s.fairCap && !s.autoSpread) return "off";
  for (const p of ["max", "balanced"] as const) {
    const x = SHAPES[p];
    if (s.trimEveryMin === x.trim && s.adaptive.enabled === x.adaptive && bg.cpuCap === x.cap && bg.eco === x.eco && s.fairCap === x.fair && s.autoSpread === x.spread) return p;
  }
  return "custom";
}
