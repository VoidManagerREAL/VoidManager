// The Accounts list's optional columns and its sort: what each shows, and what it sorts by.
import type { AccountSummary } from "../../api";
import { fmtNum, t, type Key } from "../../i18n";
import { json, useStored } from "../../ui/stored";
import { uptime } from "../launch/Running";
import { NONE } from "../monitor/format";
import { ago, formatDate } from "./shared";

export type Col = "added" | "checked" | "fps" | "playtime" | "robux" | "rap" | "joined" | "premium";
/** "order": the user's own (dragged) order; "name": the Account column. */
export type Sort = { by: "order" | "name" | Col; desc: boolean };

/** In menu and screen order. Robux is Roblox's own word in every language. */
export const COLS: readonly { id: Col; label: Key | { text: string } }[] = [
  { id: "added", label: "accounts.col.added" },
  { id: "checked", label: "accounts.col.checked" },
  { id: "fps", label: "accounts.detail.fpsCap" },
  { id: "playtime", label: "browse.tab.playtime" },
  { id: "robux", label: { text: "Robux" } },
  { id: "rap", label: "value.rap" },
  { id: "joined", label: "accounts.col.joined" },
  { id: "premium", label: { text: "Premium" } },
];
export const colLabel = (c: Col) => {
  const l = COLS.find((x) => x.id === c)!.label;
  return typeof l === "string" ? t(l) : l.text;
};

/** What the columns that aren't on the account itself read from: each by account id; a missing
 * entry shows as none. */
export type Extra = {
  playtime: Map<number, number>;
  robux: Map<number, number>;
  rap: Map<number, number>;
  /** When it joined Roblox (unix ms), as the watcher last read it. */
  joined: Map<number, number>;
  /** 1 with Premium, 0 without, as the watcher last read it. */
  premium: Map<number, number>;
};

/** A column's number for an account (what it sorts by); null: none, sorted last either way. */
export function colValue(c: Col, a: AccountSummary, x: Extra): number | null {
  switch (c) {
    case "added": return a.createdAt;
    case "checked": return a.statusCheckedAt;
    case "fps": return a.fpsCap;
    default: return x[c].get(a.id) ?? null;
  }
}

/** A column's cell for an account, in words. */
export function colText(c: Col, a: AccountSummary, x: Extra, now: number): string {
  const v = colValue(c, a, x);
  if (v === null) return NONE;
  switch (c) {
    case "added": return formatDate(v);
    case "checked": return ago(v, now);
    case "playtime": return uptime(0, v);
    case "joined": return ageText(v, now);
    case "premium": return v ? t("accounts.col.yes") : t("accounts.col.no");
    default: return fmtNum(v);
  }
}

/** How long ago an account joined Roblox: "4 y 2 mo" past a year, else "7 mo" or "12 d". */
export function ageText(joined: number, now: number): string {
  const a = new Date(joined);
  const b = new Date(now);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
  months = Math.max(0, months);
  if (months >= 12) return t("accounts.col.ageYears", { y: Math.floor(months / 12), m: months % 12 });
  if (months >= 1) return t("accounts.col.ageMonths", { m: months });
  return t("accounts.col.ageDays", { d: Math.max(0, Math.floor((now - joined) / 86_400_000)) });
}

/** `list` in the sort's order (a copy; the user's own order as it came). Accounts without a value
 * go last, and ties keep the user's order. */
export function sorted(list: AccountSummary[], sort: Sort, x: Extra, name: (a: AccountSummary) => string): AccountSummary[] {
  if (sort.by === "order") return list;
  const dir = sort.desc ? -1 : 1;
  if (sort.by === "name") return [...list].sort((a, b) => dir * name(a).localeCompare(name(b), undefined, { sensitivity: "base", numeric: true }));
  const by = sort.by;
  return [...list].sort((a, b) => {
    const [va, vb] = [colValue(by, a, x), colValue(by, b, x)];
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    return dir * (va - vb);
  });
}

/** A header click: sort by it (numbers biggest first, names A to Z), then the other way, then back
 * to the user's own order. */
export function nextSort(sort: Sort, by: "name" | Col): Sort {
  const first = by !== "name";
  if (sort.by !== by) return { by, desc: first };
  return sort.desc === first ? { by, desc: !first } : { by: "order", desc: false };
}

const isCol = (v: unknown): v is Col => COLS.some((c) => c.id === v);

/** The columns shown, kept on this PC. */
export const useCols = () =>
  useStored<Col[]>("voidmanager.accountCols", (s) => { const v = json(s); return Array.isArray(v) ? v.filter(isCol) : []; }, JSON.stringify);

/** The sort, kept on this PC. */
export const useSort = () =>
  useStored<Sort>(
    "voidmanager.accountSort",
    (s) => {
      const v = json(s) as Partial<Sort> | null;
      return v && (v.by === "order" || v.by === "name" || isCol(v.by)) ? { by: v.by, desc: !!v.desc } : { by: "order", desc: false };
    },
    JSON.stringify,
  );
