// Per-account checklists: to-dos like "claim the daily reward". A daily item ticks off for the day and
// comes back unticked the next. Pure; kept through useUiStore("checklists").

export type CheckItem = {
  id: string;
  text: string;
  daily: boolean;
  /** YYYYMMDD it was ticked (daily), or 1 (done). */
  done: number;
  /** A reminder: the day (YYYYMMDD) it pops up, from when it is due until ticked. Never daily. */
  due?: number;
};
export type Checklists = Record<string, CheckItem[]>;
export const MAX_ITEMS = 30;

export const dayKey = (d = new Date()) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

/** Whether an item counts as ticked today. */
export const isDone = (i: CheckItem, today = dayKey()) => (i.daily ? i.done === today : i.done !== 0);

/** Ticks or unticks an item (today, for a daily one). */
export const toggled = (i: CheckItem, today = dayKey()): CheckItem => ({ ...i, done: isDone(i, today) ? 0 : i.daily ? today : 1 });

export function parseChecklists(raw: unknown): Checklists {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Checklists = {};
  for (const [acc, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,15}$/.test(acc) || !Array.isArray(list)) continue;
    const items: CheckItem[] = [];
    for (const r of list) {
      if (!r || typeof r !== "object") continue;
      const o = r as Record<string, unknown>;
      if (typeof o.id !== "string" || typeof o.text !== "string" || !o.text.trim()) continue;
      const due = typeof o.due === "number" && Number.isInteger(o.due) && o.due > 19_000_000 && o.due < 30_000_000 ? o.due : undefined;
      items.push({
        id: o.id.slice(0, 40),
        text: o.text.slice(0, 140),
        daily: o.daily === true && due === undefined,
        done: typeof o.done === "number" && Number.isFinite(o.done) ? o.done : 0,
        ...(due !== undefined && { due }),
      });
      if (items.length === MAX_ITEMS) break;
    }
    if (items.length) out[acc] = items;
  }
  return out;
}

/** Across accounts: how many items are open today (for a badge). */
export const openCount = (items: CheckItem[] | undefined, today = dayKey()) => (items ?? []).filter((i) => !isDone(i, today)).length;

/** Reminders that are due (their day came) and not ticked, across accounts, soonest first. */
export function dueReminders(lists: Checklists, today = dayKey()): { accountId: number; item: CheckItem }[] {
  const out: { accountId: number; item: CheckItem }[] = [];
  for (const [acc, items] of Object.entries(lists)) {
    for (const i of items) if (i.due !== undefined && i.due <= today && !isDone(i, today)) out.push({ accountId: Number(acc), item: i });
  }
  return out.sort((a, b) => a.item.due! - b.item.due!);
}

/** "2026-12-03" (a date input's value) as YYYYMMDD; null when not a date. */
export function dayOfInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? Number(m[1]) * 10_000 + Number(m[2]) * 100 + Number(m[3]) : null;
}

/** YYYYMMDD as a Date at local midnight. */
export const dateOfDay = (d: number) => new Date(Math.floor(d / 10_000), (Math.floor(d / 100) % 100) - 1, d % 100);
