// Times and weekdays as Automation keeps them (minute of the day; Sunday = bit 0).
import { fmtDate } from "../../i18n";

export const EVERY_DAY = 127;

/** "HH:MM" for a minute of the day, and back (null when it isn't one). */
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const minuteOf = (v: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
};

/** The weekdays in this language, Sunday first (bit 0), as Windows' clock and the backend count them. */
export function weekdays() {
  // 29 Nov 2026 is a Sunday; local midnight, so no time zone moves the day.
  return Array.from({ length: 7 }, (_, i) => ({
    bit: 1 << i,
    short: fmtDate(new Date(2026, 10, 29 + i), { weekday: "short" }),
    long: fmtDate(new Date(2026, 10, 29 + i), { weekday: "long" }),
  }));
}
