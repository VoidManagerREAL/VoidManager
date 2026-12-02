// Each account's own game (Accounts › an account › What's different): "Play" on that account fills
// Play with it. This PC's own (localStorage): a place id is no secret.
import { json, readStored, useStored } from "../../ui/stored";

const KEY = "voidmanager.accountGames";

export function parseGames(text: string | null): Record<string, number> {
  const raw = json(text);
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{1,15}$/.test(k) && typeof v === "number" && Number.isSafeInteger(v) && v > 0) out[k] = v;
  }
  return out;
}

export const useAccountGames = () => useStored(KEY, parseGames, JSON.stringify);
/** Read once (Play from Accounts). */
export const accountGame = (id: number): number | null => parseGames(readStored(KEY))[String(id)] ?? null;
