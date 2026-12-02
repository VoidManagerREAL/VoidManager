// Roblox's disconnect codes, in plain words, for the Watcher (pure; scripts/test-watcher.mjs).

/** The codes VoidManager explains; `back`: whether the Watcher brings the client back after it
 * (not after the player's own leave or a sign-in somewhere else). */
export const CODES: Record<number, { back: boolean }> = {
  260: { back: true },
  264: { back: false },
  266: { back: true },
  267: { back: true },
  268: { back: true },
  273: { back: false },
  274: { back: true },
  275: { back: true },
  277: { back: true },
  278: { back: true },
  279: { back: true },
  280: { back: true },
  282: { back: true },
  285: { back: false },
  286: { back: true },
  288: { back: true },
  292: { back: true },
  517: { back: true },
  522: { back: true },
  524: { back: true },
  529: { back: true },
  610: { back: true },
  769: { back: true },
  772: { back: true },
  773: { back: true },
};

/** The disconnect code in a log's reason ("... Reason: 277", "Player: 285 (...)"), if it names one
 * VoidManager knows. */
export function codeOf(reason: string | null | undefined): number | null {
  if (!reason) return null;
  for (const m of reason.matchAll(/(?<![\d.])(\d{3})(?![\d.])/g)) {
    const n = Number(m[1]);
    if (n in CODES) return n;
  }
  return null;
}

/** Codes with something the player can do about them; the key's text is `watch.fix.<name>`. */
export const FIXES: Record<number, string> = {
  264: "elsewhere",
  267: "kicked",
  273: "elsewhere",
  277: "connection",
  279: "connection",
  282: "connection",
  292: "connection",
  517: "full",
  522: "full",
  524: "private",
  529: "roblox",
  610: "private",
  769: "teleport",
  773: "teleport",
};

/** What to do after an end: by its code when it has a fix, else by its kind (crash, hang, mem). */
export function fixOf(kind: string, reason: string | null | undefined): string | null {
  const code = codeOf(reason);
  if (code !== null) return FIXES[code] ?? null;
  return kind === "crash" ? "crash" : kind === "hang" ? "hang" : kind === "mem" ? "mem" : null;
}

/** A day of ends in short: how many of each kind and the account with the most (pure). */
export function digestOf(ends: { kind: string; accountId: number }[]): { counts: Record<string, number>; worst: { accountId: number; n: number } | null } {
  const counts: Record<string, number> = {};
  const per = new Map<number, number>();
  for (const e of ends) {
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    per.set(e.accountId, (per.get(e.accountId) ?? 0) + 1);
  }
  let worst: { accountId: number; n: number } | null = null;
  for (const [accountId, n] of per) if (n > 1 && (!worst || n > worst.n)) worst = { accountId, n };
  return { counts, worst };
}
