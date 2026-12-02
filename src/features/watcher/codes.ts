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
