// The notification centre's notices from earlier runs, as stored (pure: no IPC, so it can be
// tested). VoidManager keeps them in its encrypted database, never in the webview's own storage.

export type StoredNotice = { text: string; tone: "ok" | "error"; at: number };

/** Notices older than this are dropped when read back. */
export const KEEP_MS = 7 * 86_400_000;
/** At most this many are kept, newest first. */
export const KEEP_COUNT = 100;
/** One notice's text is cut to this many characters when stored. */
const TEXT_MAX = 500;

/** The stored notices that are still worth showing, newest first; anything that doesn't parse is
 * left out rather than failing the whole list. */
export function parseHistory(raw: string | null | undefined, now = Date.now()): StoredNotice[] {
  let list: unknown;
  try {
    list = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: StoredNotice[] = [];
  for (const n of list) {
    if (!n || typeof n !== "object") continue;
    const { text, tone, at } = n as Record<string, unknown>;
    if (typeof text !== "string" || !text || typeof at !== "number" || !Number.isFinite(at)) continue;
    if (at > now + 60_000 || now - at > KEEP_MS) continue;
    out.push({ text: text.slice(0, TEXT_MAX), tone: tone === "error" ? "error" : "ok", at });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, KEEP_COUNT);
}

/** The notices as stored: newest first, within KEEP_COUNT, texts cut to TEXT_MAX. */
export function historyText(list: StoredNotice[]): string {
  return JSON.stringify(list.slice(0, KEEP_COUNT).map(({ text, tone, at }) => ({ text: text.slice(0, TEXT_MAX), tone, at })));
}
