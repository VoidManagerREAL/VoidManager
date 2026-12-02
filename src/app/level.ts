import { useSyncExternalStore } from "react";
import { signal } from "../ui/signal";
import { readStored, writeStored } from "../ui/stored";
import type { Section } from "./navigation";

// How much of VoidManager shows: the first-run question ("Have you used an account manager
// before?") picks it, Settings › General changes it. Hidden places still open from search and
// shortcuts; they're just not on the rail. Kept on this PC.
export type Level = "beginner" | "intermediate" | "master";
export const LEVELS: readonly Level[] = ["beginner", "intermediate", "master"];
const KEY = "voidmanager.level";

/** The first level each place shows at. */
export const SECTION_LEVEL: Record<Section, Level> = {
  home: "beginner",
  play: "beginner",
  live: "beginner",
  browse: "beginner",
  accounts: "beginner",
  boost: "intermediate",
  macros: "intermediate",
  clicker: "intermediate",
  servers: "intermediate",
  discord: "intermediate",
  stats: "intermediate",
  phone: "master",
  automation: "master",
  dev: "master",
  monitor: "master",
  mods: "master",
  crashes: "master",
  debug: "master",
};

const { subscribe, notify } = signal();
const read = (): Level | null => {
  const v = readStored(KEY);
  return v === "beginner" || v === "intermediate" || v === "master" ? v : null;
};
let level = read();

/** This PC's level; Master until one is picked, so nothing is hidden from someone who skipped. */
export const currentLevel = (): Level => level ?? "master";
/** True once the first-run question was answered (or a level picked in Settings). */
export const levelPicked = () => level !== null;

export function setLevel(next: Level) {
  level = next;
  writeStored(KEY, next);
  notify();
}

export const useLevel = () => useSyncExternalStore(subscribe, currentLevel, () => "master" as Level);

/** True when `section` is on the rail at `at`. */
export const shows = (section: Section, at: Level) => LEVELS.indexOf(SECTION_LEVEL[section]) <= LEVELS.indexOf(at);
