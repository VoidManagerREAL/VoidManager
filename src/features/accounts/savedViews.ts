// Accounts › Saved views: a search, a status filter, a group (or smart group) and whether archived
// accounts show, under a name. This PC's own (localStorage), like smart groups.
import { json, useStored } from "../../ui/stored";

export type SavedView = { name: string; q: string; filter: string; group: number | null; smart: string | null; archived: boolean };
const KEY = "voidmanager.accountViews";
export const MAX_VIEWS = 12;

export function parseViews(text: string | null): SavedView[] {
  const raw = json(text);
  if (!Array.isArray(raw)) return [];
  const out: SavedView[] = [];
  for (const v of raw) {
    if (!v || typeof v !== "object") continue;
    const name = typeof v.name === "string" ? v.name.trim().slice(0, 40) : "";
    if (!name || out.some((x) => x.name === name)) continue;
    out.push({
      name,
      q: typeof v.q === "string" ? v.q.slice(0, 100) : "",
      filter: typeof v.filter === "string" ? v.filter : "all",
      group: Number.isSafeInteger(v.group) ? v.group : null,
      smart: typeof v.smart === "string" ? v.smart : null,
      archived: v.archived === true,
    });
    if (out.length === MAX_VIEWS) break;
  }
  return out;
}

export const useSavedViews = () => useStored(KEY, parseViews, JSON.stringify);
