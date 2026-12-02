// The command palette (Ctrl+K) is drawn by the shell; anything above it (the app menu) opens it here.
const subs = new Set<() => void>();

/** Opens the command palette, if the shell is on screen. */
export function openPalette() {
  subs.forEach((f) => f());
}

/** The shell's: called when something asks for the palette. */
export function onPaletteRequest(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
