// Timers over clients: a countdown on a Live tile (a boss respawn, a crop, a cooldown), kept per
// account in this browser's storage so a reload keeps it. Pure apart from storage.
import { readStored, writeStored } from "../../ui/stored";

export type Timer = { endsAt: number; label: string };
const KEY = "voidmanager.liveTimers";

export function readTimers(): Record<number, Timer> {
  try {
    const v = JSON.parse(readStored(KEY) ?? "{}") as Record<string, Timer>;
    const out: Record<number, Timer> = {};
    for (const [k, t] of Object.entries(v)) if (typeof t?.endsAt === "number" && typeof t.label === "string") out[Number(k)] = t;
    return out;
  } catch {
    return {};
  }
}

export function writeTimers(t: Record<number, Timer>) {
  writeStored(KEY, JSON.stringify(t));
}

/** "4:05" or "1:02:03" left, never below zero. */
export function left(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
