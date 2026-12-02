import { useState, type KeyboardEvent } from "react";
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

/** VoidManager's dock: every main place as an icon on a floating glass bar at the bottom of the
 * window. The place on screen opens into a pill with its name; the others name themselves on
 * hover. The tools sit behind "More", Settings at the end. Left and right arrows move along it. */
export function Dock({ model }: { model: IslandModel }) {
  const reduced = useReducedMotionFlag();
  const [first] = useState(() => !laid);
  laid = true;
  const more = useAnchor();
  const main = ordered(model.main, model.mainOrder.ids);
  const tools = model.groups[0];
  const toolLeaves = tools ? ordered(tools.children, tools.order?.ids ?? []) : [];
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
      <ul className="dock-list">{main.map(item)}</ul>
      {tools && toolLeaves.length > 0 && (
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
          </Popover>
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
