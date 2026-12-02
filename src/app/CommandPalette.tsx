import "./palette.css";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { t, type Key } from "../i18n";
import { Kbd } from "../ui/Bits";
import { useModal } from "../ui/Dialog";
import { Icon, type IconName } from "../ui/Icon";

export type CommandGroup = "views" | "actions" | "favourites" | "accounts";
export type Command = {
  id: string;
  group: CommandGroup;
  label: string;
  /** Searched too, not shown (a view's old name, an account's username). */
  keywords?: string;
  icon?: IconName;
  /** Drawn before the label instead of `icon` (an account's avatar). */
  leading?: ReactNode;
  hint?: string;
  kbd?: string;
  run: () => void;
};

const GROUPS: Record<CommandGroup, Key> = {
  views: "palette.views",
  actions: "palette.actions",
  favourites: "palette.favourites",
  accounts: "palette.accounts",
};
const ORDER: CommandGroup[] = ["actions", "views", "favourites", "accounts"];
const MAX_SHOWN = 60;

/** How well `query` fits `text` (pure): a prefix best, then a word start, then letters in order;
 * null when not all of its letters are there in order. */
export function score(text: string, query: string): number | null {
  const s = text.toLowerCase();
  const q = query.toLowerCase().trim();
  if (!q) return 0;
  if (s.startsWith(q)) return 1000 - s.length;
  const word = s.indexOf(` ${q}`);
  if (word >= 0) return 800 - word;
  const at = s.indexOf(q);
  if (at >= 0) return 600 - at;
  let i = 0;
  let gaps = 0;
  for (const c of s) {
    if (i < q.length && c === q[i]) i++;
    else if (i > 0 && i < q.length) gaps++;
  }
  return i === q.length ? 300 - gaps : null;
}

/** Ctrl+K: every view, action, favourite and account, one search away. Arrows move, Enter runs. */
export function CommandPalette({ open, onClose, commands, extra }: { open: boolean; onClose: () => void; commands: Command[]; extra?: (query: string) => Command[] }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const modal = useModal(open, onClose, () => input.current?.focus());

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
  }, [open]);

  const shown = useMemo(() => {
    const q = query.trim();
    const scored = commands
      .map((c) => ({ c, s: Math.max(score(c.label, q) ?? -1, c.keywords ? (score(c.keywords, q) ?? -1) : -1) }))
      .filter((x) => x.s >= 0);
    // Typed: the best fits first. Empty: by group, in each group's own order.
    if (q) scored.sort((a, b) => b.s - a.s);
    else scored.sort((a, b) => ORDER.indexOf(a.c.group) - ORDER.indexOf(b.c.group));
    // What the text itself is (a pasted favourite code) comes first.
    return [...(extra?.(q) ?? []), ...scored.slice(0, MAX_SHOWN).map((x) => x.c)];
  }, [commands, query, extra]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    // After the dialog has let go of the focus, so what the command opens can take it.
    requestAnimationFrame(c.run);
  };
  const typed = query.trim() !== "";
  return (
    <dialog
      {...modal}
      className="dlg palette"
      aria-label={t("palette.open")}
      data-tauri-drag-region="false"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const n = shown.length;
          if (n) setActive((i) => (i + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
        } else if (e.key === "Enter") {
          e.preventDefault();
          run(shown[active]);
        }
      }}
    >
      <div className="palette-search">
        <Icon name="search" size={16} className="text-fg-3" />
        <input
          ref={input}
          className="palette-input"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
          aria-label={t("palette.open")}
          placeholder={t("palette.placeholder")}
          value={query}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
        />
        <Kbd keys="Esc" />
      </div>
      <ul ref={list} id={listId} role="listbox" className="palette-list" aria-label={t("palette.open")}>
        {shown.length === 0 && <li className="palette-empty">{t("palette.empty")}</li>}
        {shown.map((c, i) => {
          const head = !typed && (i === 0 || shown[i - 1].group !== c.group);
          return (
            <li key={c.id} role="presentation">
              {head && <div className="palette-group" role="presentation">{t(GROUPS[c.group])}</div>}
              <div
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === active}
                className="palette-item"
                onPointerMove={() => i !== active && setActive(i)}
                onClick={() => run(c)}
              >
                <span className="palette-lead">{c.leading ?? (c.icon && <Icon name={c.icon} size={15} />)}</span>
                <span className="truncate flex-1 min-w-0">{c.label}</span>
                {typed && <span className="palette-tag">{t(GROUPS[c.group])}</span>}
                {c.hint && <span className="meta truncate max-w-[40%]">{c.hint}</span>}
                {c.kbd && <Kbd keys={c.kbd} />}
              </div>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
