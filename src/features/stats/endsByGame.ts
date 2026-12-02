// Kick analytics: how clients ended, per game, with the reason Roblox gave most there. Pure.
type End = { kind: string; reason: string | null; placeId: number | null };
export type GameEnds = { placeId: number; total: number; kinds: Record<string, number>; topReason: string | null };

/** Games by how many clients ended there, most first (at most `max`). Ends with no game are left out;
 * memory and timed restarts are VoidManager's own and don't count. */
export function endsByGame(ends: End[], max = 6): GameEnds[] {
  const by = new Map<number, { total: number; kinds: Record<string, number>; reasons: Map<string, number> }>();
  for (const e of ends) {
    if (e.placeId === null || e.kind === "mem" || e.kind === "timed") continue;
    const g = by.get(e.placeId) ?? { total: 0, kinds: {} as Record<string, number>, reasons: new Map<string, number>() };
    g.total++;
    g.kinds[e.kind] = (g.kinds[e.kind] ?? 0) + 1;
    const r = e.reason?.trim();
    if (r) g.reasons.set(r, (g.reasons.get(r) ?? 0) + 1);
    by.set(e.placeId, g);
  }
  return [...by]
    .sort((a, b) => b[1].total - a[1].total || a[0] - b[0])
    .slice(0, max)
    .map(([placeId, g]) => ({ placeId, total: g.total, kinds: g.kinds, topReason: [...g.reasons].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null }));
}
