// Setup packs: a way of playing, set up in one click (pure; scripts/test-packs.mjs).
import type { Settings } from "../../bindings/Settings";
import type { SettingsPatch } from "../../bindings/SettingsPatch";

export type Pack = "afk" | "multibox" | "main" | "lowEnd";
export const PACKS: Pack[] = ["afk", "multibox", "main", "lowEnd"];

/** What each pack sets; everything it doesn't name is left as it is. */
export function packPatch(pack: Pack, s: Settings): SettingsPatch {
  switch (pack) {
    // Left running for hours: brought back when it drops, quiet, small and light.
    case "afk":
      return { autoRejoin: true, autoRestartOnCrash: true, antiAfk: { ...s.antiAfk, enabled: true }, windowLayout: "tiny", muteOnLaunch: true, soundFollowsFocus: false, fpsCap: 15, trimAboveMb: 350, closeIdleMin: 10 };
    // Playing several at once: a tile each, sound and keys go where you are.
    case "multibox":
      return { autoRejoin: true, autoRestartOnCrash: true, windowLayout: "fit", tileKeys: true, soundFollowsFocus: true, hoverFocus: true, colorFrames: true, fadeBackground: 0, muteOnLaunch: false };
    // One big client you play, the rest small at the side.
    case "main":
      return { autoRejoin: true, autoRestartOnCrash: true, windowLayout: "main", soundFollowsFocus: true, hoverFocus: false, colorFrames: true, fadeBackground: 30 };
    // An older PC: everything as light as it goes.
    case "lowEnd":
      return { lighterRendering: true, lowGraphics: true, fpsCap: 20, trimAboveMb: 300, trimEveryMin: 5, closeIdleMin: 10 };
  }
}

/** Whether the settings already are this pack. */
export function isPack(pack: Pack, s: Settings): boolean {
  const p = packPatch(pack, s) as Record<string, unknown>;
  const cur = s as unknown as Record<string, unknown>;
  return Object.entries(p).every(([k, v]) => JSON.stringify(cur[k]) === JSON.stringify(v));
}
