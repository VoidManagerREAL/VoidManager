import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { t } from "../../i18n";
import { Icon } from "../Icon";
import { SPRING, staggerDelay, useReducedMotionFlag } from "../motion";
import { readStored, writeStored } from "../stored";
import type { IslandLeaf, IslandModel } from "../island/model";

/** Laid out once per page life: a remount (a lock and unlock) doesn't run the entrance again. */
let laid = false;
const TOOLS_OPEN = "voidmanager.navToolsOpen";

/** Narrow windows show the icons only (tokens.css narrows --nav-w at the same width). */
const NARROW = "(max-width: 1100px)";
const narrowNow = () => window.matchMedia(NARROW).matches;
const onNarrow = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** `ids` first in that order, then whatever they don't name. */
function ordered(leaves: IslandLeaf[], ids: string[]): IslandLeaf[] {
  const at = (l: IslandLeaf) => {
    const i = ids.indexOf(l.id);
    return i < 0 ? ids.length + leaves.indexOf(l) : i;
  };
  return [...leaves].sort((a, b) => at(a) - at(b));
}

/** The left rail: every place VoidManager has, with its name. The place on screen stands on one raised
 * brick that slides to whichever place is picked next. Tools fold under their own heading
 * (remembered); Settings sits at the foot. Up and down arrows move between places. Narrow windows
 * keep the icons only, each with its name as a tooltip. */
export function NavRail({ model }: { model: IslandModel }) {
  const reduced = useReducedMotionFlag();
  const narrow = useSyncExternalStore(onNarrow, narrowNow);
  const [first] = useState(() => !laid);
  laid = true;
  const [toolsOpen, setToolsOpen] = useState(() => readStored(TOOLS_OPEN) !== "0");
  const main = ordered(model.main, model.mainOrder.ids);
  const tools = model.groups[0];
  const toolLeaves = tools ? ordered(tools.children, tools.order?.ids ?? []) : [];
  // A tool on screen keeps its group open: the brick is never hidden.
  const toolCurrent = toolLeaves.some((l) => l.current);
  const showTools = toolsOpen || toolCurrent;
  let n = 0;

  const keys = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-nav]")];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : i + (e.key === "ArrowDown" ? 1 : -1);
    const el = all[(next + all.length) % all.length];
    if (!el) return;
    e.preventDefault();
    el.focus();
  };

  const item = (leaf: IslandLeaf) => <Item key={leaf.id} leaf={leaf} enter={first && !reduced ? n++ : null} reduced={reduced} narrow={narrow} />;

  return (
    <nav className="navrail" aria-label={model.label} onKeyDown={keys}>
      <ul className="navrail-list">{main.map(item)}</ul>
      {tools && (
        <div className="navrail-group">
          <button
            type="button"
            className="navrail-head"
            data-nav
            aria-expanded={showTools}
            disabled={toolCurrent}
            onClick={() => {
              setToolsOpen(!toolsOpen);
              writeStored(TOOLS_OPEN, toolsOpen ? "0" : "1");
            }}
          >
            <span className="navrail-head-text">{tools.label}</span>
            <Icon name="chevron" size={12} className="navrail-chev" />
          </button>
          <motion.ul
            className="navrail-list"
            initial={false}
            animate={{ height: showTools ? "auto" : 0, opacity: showTools ? 1 : 0 }}
            transition={reduced ? { duration: 0 } : { height: SPRING.size, opacity: { duration: 0.16 } }}
            style={{ overflow: "clip" }}
            inert={!showTools}
          >
            {toolLeaves.map(item)}
          </motion.ul>
        </div>
      )}
      <ul className="navrail-list navrail-foot">{model.end.map(item)}</ul>
    </nav>
  );
}

/** A place: its icon, its name, a count while it has one, a badge when something needs a look. */
function Item({ leaf, enter, reduced, narrow }: { leaf: IslandLeaf; enter: number | null; reduced: boolean; narrow: boolean }) {
  const named = [leaf.label, leaf.count, leaf.badge || undefined].filter((x) => x !== undefined).join(", ");
  return (
    <motion.li
      data-section={leaf.id}
      className="navrail-slot"
      initial={enter === null ? false : { opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={enter === null ? undefined : { ...SPRING.snappy, delay: 0.08 + staggerDelay(enter) }}
    >
      <button
        type="button"
        className="navrail-item"
        data-nav
        aria-current={leaf.current ? "page" : undefined}
        aria-label={named}
        // Its name shows beside it, so the tooltip only names it when narrow; the shortcut always.
        data-tip={narrow ? leaf.label : leaf.shortcut ? t("nav.shortcut") : undefined}
        data-tip-kbd={leaf.shortcut}
        onClick={leaf.onSelect}
      >
        {leaf.current && (
          <motion.span
            layoutId="navrail-brick"
            className="navrail-brick"
            aria-hidden="true"
            transition={reduced ? { duration: 0 } : SPRING.snappy}
          />
        )}
        <Icon name={leaf.icon} size={17} className="navrail-icon" />
        <span className="navrail-label" aria-hidden="true">{leaf.label}</span>
        {leaf.count !== undefined && <span className="navrail-count" aria-hidden="true">{leaf.count}</span>}
        {!!leaf.badge && <span className="navrail-badge" aria-hidden="true">{leaf.badge}</span>}
      </button>
    </motion.li>
  );
}
