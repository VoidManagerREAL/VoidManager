// The link vault: game, server and private-server links you keep, with notes and tags. Pure (no React,
// no IPC); kept in the encrypted database through useUiStore("linkVault").

export type SavedLink = { id: string; name: string; link: string; notes: string; tags: string[]; at: number };
export const MAX_LINKS = 300;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Tags as typed ("vip, farm  Dev") → ["vip", "farm", "dev"]: lower case, no repeats, at most 8. */
export function tagsOf(text: string): string[] {
  return [...new Set(text.split(/[,\s]+/).map((t) => t.trim().toLowerCase().slice(0, 24)).filter(Boolean))].slice(0, 8);
}

export function parseLinks(raw: unknown): SavedLink[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedLink[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const id = str(o.id, 40);
    const link = str(o.link, 2048).trim();
    if (!id || !link) continue;
    out.push({
      id,
      name: str(o.name, 80).trim() || link.slice(0, 80),
      link,
      notes: str(o.notes, 1000),
      tags: Array.isArray(o.tags) ? tagsOf(o.tags.filter((t) => typeof t === "string").join(",")) : [],
      at: typeof o.at === "number" && Number.isFinite(o.at) ? o.at : 0,
    });
    if (out.length === MAX_LINKS) break;
  }
  return out;
}

/** The links a search and a tag pick out, newest first. The search looks at names, notes and tags. */
export function filterLinks(links: SavedLink[], query: string, tag: string | null): SavedLink[] {
  const q = query.trim().toLowerCase();
  return links
    .filter((l) => (tag === null || l.tags.includes(tag)) && (!q || `${l.name}\n${l.notes}\n${l.tags.join(" ")}`.toLowerCase().includes(q)))
    .sort((a, b) => b.at - a.at);
}

/** Every tag in use, most used first. */
export function allTags(links: SavedLink[]): string[] {
  const n = new Map<string, number>();
  for (const l of links) for (const t of l.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}
