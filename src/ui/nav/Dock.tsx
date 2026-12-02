import { useState, type KeyboardEvent } from "react";
import { Dialog } from "../Dialog";
import { Switch } from "../controls";
import { readStored, writeStored } from "../stored";
import { motion } from "motion/react";
import { t } from "../../i18n";
import { Icon } from "../Icon";
import { SPRING, staggerDelay, useReducedMotionFlag } from "../motion";
import { MenuItem, Popover, useAnchor } from "../Popover";
import type { IslandLeaf, IslandModel } from "../island/model";

/** Laid out once per page life: a remount (a lock and unlock) doesn't rise in again. */
let laid = false;

/** `ids` first in that order, then whatever they don't name. */
function ordered(leaves: IslandLeaf[], ids: string[]): IslandLeaf[] {
  const at = (l: IslandLeaf) => {
    const i = ids.indexOf(l.id);
    return i < 0 ? ids.length + leaves.indexOf(l) : i;
  };
  return [...leaves].sort((a, b) => at(a) - at(b));
}

/** Which places the person moved: tools pinned to the dock, main places sent to More. */
type DockPrefs = { pinned: string[]; hidden: string[] };
const PREFS_KEY = "voidmanager.dock";
function readPrefs(): DockPrefs {
  try {
    const v = JSON.parse(readStored(PREFS_KEY) ?? "{}");
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : []);
    return { pinned: list(v.pinned), hidden: list(v.hidden) };
  } catch {
    return { pinned: [], hidden: [] };
  }
}

/** VoidManager's dock: every main place as an icon on a floating glass bar at the bottom of the
 * window. The place on screen opens into a pill with its name; the others name themselves on
 * hover. The tools sit behind "More", Settings at the end. Left and right arrows move along it. */
export function Dock({ model }: { model: IslandModel }) {
  const reduced = useReducedMotionFlag();
  const [first] = useState(() => !laid);
  laid = true;
  const more = useAnchor();
  const [prefs, setPrefsState] = useState(readPrefs);
  const [editing, setEditing] = useState(false);
  const setPrefs = (p: DockPrefs) => {
    writeStored(PREFS_KEY, JSON.stringify(p));
    setPrefsState(p);
  };
  const allMain = ordered(model.main, model.mainOrder.ids);
  const tools = model.groups[0];
  const allTools = tools ? ordered(tools.children, tools.order?.ids ?? []) : [];
  // At least one main place always stays on the dock.
  const main = [...allMain.filter((l) => !prefs.hidden.includes(l.id)), ...allTools.filter((l) => prefs.pinned.includes(l.id))];
  const shownMain = main.length ? main : allMain.slice(0, 1);
  const toolLeaves = [...allMain.filter((l) => !shownMain.includes(l)), ...allTools.filter((l) => !shownMain.includes(l))];
  const toolCurrent = toolLeaves.find((l) => l.current);
  let n = 0;

  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-nav]")];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const fwd = (e.key === "ArrowRight") !== rtl;
    const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : i + (fwd ? 1 : -1);
    const el = all[(next + all.length) % all.length];
    if (!el) return;
    e.preventDefault();
    el.focus();
  };
  const item = (leaf: IslandLeaf) => <DockItem key={leaf.id} leaf={leaf} enter={first && !reduced ? n++ : null} reduced={reduced} />;

  return (
    <motion.nav
      className="dock"
      aria-label={model.label}
      onKeyDown={keys}
      initial={first && !reduced ? { y: 40, opacity: 0 } : false}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING.snappy}
    >
      <ul className="dock-list">{shownMain.map(item)}</ul>
      {tools && (
        <>
          <span className="dock-sep" aria-hidden="true" />
          <ul className="dock-list">
            {toolCurrent && item(toolCurrent)}
            <li className="dock-slot">
              <button
                type="button"
                className="dock-item"
                data-nav
                popoverTarget="dock-more"
                style={more.style}
                aria-label={tools.label}
                data-tip={tools.label}
              >
                <Icon name="dots" size={19} className="dock-icon" />
              </button>
            </li>
          </ul>
          <Popover id="dock-more" anchor={more.name} placement="above-center" role="menu" label={tools.label} className="dock-more">
            {toolLeaves.map((l) => (
              <MenuItem key={l.id} icon={l.icon} kbd={l.shortcut} onSelect={l.onSelect}>
                {l.label}
              </MenuItem>
            ))}
            <div className="menu-sep" role="separator" />
            <MenuItem icon="sliders" onSelect={() => setEditing(true)}>
              {t("dock.edit")}
            </MenuItem>
          </Popover>
          <Dialog open={editing} onClose={() => setEditing(false)} title={t("dock.edit")} width={380}>
            <p className="text-[13px] text-fg-2 mb-3">{t("dock.editHint")}</p>
            <ul className="flex flex-col gap-1 max-h-[55vh] overflow-y-auto">
              {[...allMain, ...allTools].map((l) => {
                const isMain = allMain.includes(l);
                const on = isMain ? !prefs.hidden.includes(l.id) : prefs.pinned.includes(l.id);
                const flip = (v: boolean) =>
                  setPrefs(
                    isMain
                      ? { ...prefs, hidden: v ? prefs.hidden.filter((x) => x !== l.id) : [...prefs.hidden, l.id] }
                      : { ...prefs, pinned: v ? [...prefs.pinned, l.id] : prefs.pinned.filter((x) => x !== l.id) },
                  );
                return (
                  <li key={l.id}>
                    <label className="flex items-center gap-3 py-1.5 px-1 text-[13.5px]">
                      <Icon name={l.icon} size={17} />
                      <span className="flex-1">{l.label}</span>
                      <Switch label={l.label} checked={on} onChange={flip} />
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="flex justify-end mt-3">
              <button type="button" className="btn btn-md" onClick={() => setPrefs({ pinned: [], hidden: [] })}>
                {t("dock.reset")}
              </button>
            </div>
          </Dialog>
        </>
      )}
      <span className="dock-sep" aria-hidden="true" />
      <ul className="dock-list">{model.end.map(item)}</ul>
    </motion.nav>
  );
}

/** A place: its icon, and on screen its name too, with a glow under it. */
function DockItem({ leaf, enter, reduced }: { leaf: IslandLeaf; enter: number | null; reduced: boolean }) {
  const named = [leaf.label, leaf.count, leaf.badge || undefined].filter((x) => x !== undefined).join(", ");
  return (
    <motion.li
      data-section={leaf.id}
      className="dock-slot"
      layout={!reduced}
      transition={SPRING.snappy}
      initial={enter === null ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0, transition: enter === null ? SPRING.snappy : { ...SPRING.snappy, delay: 0.12 + staggerDelay(enter) } }}
    >
      <button
        type="button"
        className="dock-item"
        data-nav
        aria-current={leaf.current ? "page" : undefined}
        aria-label={named}
        data-tip={leaf.current ? (leaf.shortcut ? t("nav.shortcut") : undefined) : leaf.label}
        data-tip-kbd={leaf.shortcut}
        onClick={leaf.onSelect}
      >
        {leaf.current && <motion.span layoutId="dock-orb" className="dock-orb" aria-hidden="true" transition={reduced ? { duration: 0 } : SPRING.snappy} />}
        <Icon name={leaf.icon} size={19} className="dock-icon" />
        {leaf.current && (
          <motion.span className="dock-label" aria-hidden="true" initial={reduced ? false : { opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} transition={SPRING.snappy}>
            {leaf.label}
          </motion.span>
        )}
        {!!leaf.badge && <span className="dock-badge" aria-hidden="true">{leaf.badge}</span>}
        {leaf.count !== undefined && !leaf.badge && <span className="dock-count" aria-hidden="true">{leaf.count}</span>}
      </button>
    </motion.li>
  );
}
