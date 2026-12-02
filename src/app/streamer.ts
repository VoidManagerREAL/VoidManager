// Streamer mode: account names become "Account 3", avatars and @usernames hide (`.priv`), so the
// window can be shown on stream. A preference of this PC's (kept in the browser storage), not a
// setting: it should switch at once, even before the vault opens.
import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../ui/stored";

const KEY = "voidmanager.streamer";
let on = readStored(KEY) === "1";
const subs = new Set<() => void>();
const mark = () => document.documentElement.toggleAttribute("data-streamer", on);
mark();

export const isStreamer = () => on;

export function setStreamer(v: boolean) {
  on = v;
  writeStored(KEY, v ? "1" : "0");
  mark();
  subs.forEach((f) => f());
}

/** Re-renders when streamer mode switches. */
export function useStreamer() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    isStreamer,
  );
}
