// Macro steps: the new step of each kind, the key names the runner knows (src-tauri
// instances/macros.rs `scan_of`), and a macro's one-line summary. Pure, for scripts/test-macros.mjs.
import type { Macro } from "../../bindings/Macro";
import type { MacroStep } from "../../bindings/MacroStep";

export type StepKind = MacroStep["kind"];

export const STARTERS: { [K in StepKind]: () => Extract<MacroStep, { kind: K }> } = {
  key: () => ({ kind: "key", key: "E", holdMs: 80 }),
  text: () => ({ kind: "text", text: "" }),
  click: () => ({ kind: "click", x: 0.5, y: 0.5, right: false }),
  wait: () => ({ kind: "wait", ms: 1000 }),
  press: () => ({ kind: "press", key: "W", down: true }),
  repeat: () => ({ kind: "repeat", back: 1, times: 3 }),
  ifColor: () => ({ kind: "ifColor", x: 0.5, y: 0.5, color: "#ffffff", tolerance: 8, skip: 1 }),
};

/** The most steps a macro has (`macros::MAX_STEPS`). */
export const MAX_STEPS = 500;

const NAMED: Record<string, string> = {
  Space: "Space", Enter: "Enter", NumpadEnter: "Enter", Tab: "Tab", Escape: "Escape", Backspace: "Backspace",
  ShiftLeft: "Shift", ShiftRight: "Shift", ControlLeft: "Ctrl", ControlRight: "Ctrl", AltLeft: "Alt", AltRight: "Alt",
  ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
  Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Backquote: "`",
  Backslash: "\\", Comma: ",", Period: ".", Slash: "/",
};

/** A key's name from `KeyboardEvent.code`, by its place on the keyboard (so a layout doesn't
 * change which key Roblox gets); null for a key macros can't press. */
export function keyName(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1]!;
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (digit) return digit[1]!;
  const f = /^F([0-9]{1,2})$/.exec(code);
  if (f && Number(f[1]) >= 1 && Number(f[1]) <= 12) return `F${f[1]}`;
  return NAMED[code] ?? null;
}

/** "5 steps · 3 times · every 10 min · Alt 01, Alt 02": what a macro does, in one line. Words
 * come from `say` (the i18n strings), so this stays pure. */
export type Say = { steps: (n: number) => string; times: (n: number) => string; every: (n: number) => string; all: string };
export function summaryOf(m: Macro, names: string[], say: Say): string {
  const parts = [say.steps(m.steps.length)];
  if (m.times > 1) parts.push(say.times(m.times));
  if (m.everyMin > 0) parts.push(say.every(m.everyMin));
  parts.push(m.accounts.length === 0 ? say.all : names.join(", ") || say.all);
  return parts.join(" · ");
}

/** Built-in macros to start from; `name` is an i18n key. */
export const TEMPLATES: { id: string; name: string; steps: MacroStep[]; times: number; everyMin: number }[] = [
  {
    id: "antiAfk",
    name: "macros.tpl.antiAfk",
    steps: [{ kind: "key", key: "W", holdMs: 400 }, { kind: "wait", ms: 300 }, { kind: "key", key: "S", holdMs: 400 }, { kind: "key", key: "Space", holdMs: 60 }],
    times: 1,
    everyMin: 10,
  },
  {
    id: "jump",
    name: "macros.tpl.jump",
    steps: [{ kind: "key", key: "Space", holdMs: 60 }, { kind: "wait", ms: 450 }],
    times: 20,
    everyMin: 0,
  },
  {
    id: "chat",
    name: "macros.tpl.chat",
    steps: [{ kind: "key", key: "/", holdMs: 40 }, { kind: "wait", ms: 180 }, { kind: "text", text: "gg" }, { kind: "key", key: "Enter", holdMs: 40 }],
    times: 1,
    everyMin: 0,
  },
  {
    id: "look",
    name: "macros.tpl.look",
    steps: [{ kind: "key", key: "Left", holdMs: 1200 }, { kind: "wait", ms: 300 }, { kind: "key", key: "Right", holdMs: 1200 }],
    times: 1,
    everyMin: 5,
  },
  {
    id: "collect",
    name: "macros.tpl.collect",
    steps: [{ kind: "key", key: "E", holdMs: 80 }, { kind: "wait", ms: 1500 }],
    times: 30,
    everyMin: 0,
  },
];

const SHARE = "VMM1.";
const KINDS = new Set(Object.keys(STARTERS));

/** A macro as a code to paste elsewhere: its name, steps and repeats (never its accounts). */
export function shareCode(m: Macro): string {
  const json = JSON.stringify({ n: m.name, s: m.steps, t: m.times, e: m.everyMin, g: m.trigger });
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return SHARE + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The macro in a share code (a new one: no id, every client), or null when it isn't one. */
export function fromShareCode(code: string): Macro | null {
  const c = code.trim();
  if (!c.startsWith(SHARE)) return null;
  try {
    const b64 = c.slice(SHARE.length).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
    if (typeof v?.n !== "string" || !Array.isArray(v.s) || (v.s.length === 0 && v.g?.notify !== true) || v.s.length > MAX_STEPS) return null;
    if (!v.s.every((x: { kind?: unknown }) => typeof x?.kind === "string" && KINDS.has(x.kind))) return null;
    const times = Number.isInteger(v.t) && v.t >= 1 && v.t <= 999 ? v.t : 1;
    const everyMin = Number.isInteger(v.e) && v.e >= 0 && v.e <= 1440 ? v.e : 0;
    const g = v.g;
    const trigger =
      g && typeof g.color === "string" && /^#[0-9a-f]{6}$/i.test(g.color) && [g.x, g.y].every((n: unknown) => typeof n === "number" && n >= 0 && n <= 1)
        ? { x: g.x, y: g.y, color: g.color, tolerance: Math.max(0, Math.min(100, Math.round(Number(g.tolerance) || 0))), cooldownS: Math.max(1, Math.min(3600, Math.round(Number(g.cooldownS) || 10))), notify: g.notify === true }
        : null;
    return { id: "", name: v.n.slice(0, 40), steps: v.s as MacroStep[], times, everyMin, accounts: [], trigger };
  } catch {
    return null;
  }
}
