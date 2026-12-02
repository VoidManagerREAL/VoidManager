import { playSound, type Sound } from "./sounds";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { api, asError, type ErrorPayload } from "../api";
import { historyText, KEEP_COUNT, parseHistory } from "./noticeHistory";
import { readStored, writeStored } from "./stored";
import { Button, IconButton } from "./Button";
import { isRtl, t, type Key } from "../i18n";
import { SPRING, TWEEN, useReducedMotionFlag } from "./motion";
import { signal } from "./signal";

export type Tone = "ok" | "error";
/** `action`: one button on the toast (Undo), which dismisses it. */
export type ToastAction = { label: string; run: () => void };
type Item = { id: number; text: string; tone: Tone; action?: ToastAction };

let items: Item[] = [];
let nextId = 0;
const { subscribe, notify } = signal();
const publish = (next: Item[]) => {
  items = next;
  notify();
};

/** Gone from the list at once; AnimatePresence plays its exit. */
function dismiss(id: number) {
  timers.delete(id);
  publish(items.filter((t) => t.id !== id));
}

/** Shows a short message at the bottom end. Callable from anywhere, including outside React. A
 *  sticky one stays until dismissed. */
/** Every toast, newest first (the notification centre), and how many came since it was last
 * opened. Those of earlier runs (`earlier`) come back from VoidManager's encrypted database once the vault
 * is open (`loadPastToasts`), unless "Keep after restart" is off: a toast can name an account, so
 * they are never kept in the webview's own storage. */
export type Past = { id: number; text: string; tone: Tone; at: number; earlier?: boolean };
let past: Past[] = [];
let unread = 0;
const pastSubs = new Set<() => void>();
let snap = { past, unread };
function publishPast() {
  snap = { past, unread };
  pastSubs.forEach((f) => f());
}

const KEEP_KEY = "voidmanager.noticesKeep";
/** Whether notices are kept after a restart (this PC's own choice; on unless turned off). */
export function keepingNotices() {
  return readStored(KEEP_KEY) !== "0";
}
const keepSubs = new Set<() => void>();
export function useKeepNotices() {
  return useSyncExternalStore(
    (f) => {
      keepSubs.add(f);
      return () => void keepSubs.delete(f);
    },
    keepingNotices,
  );
}
/** Off forgets the stored notices at once (this run's stay in the list); on keeps them from now. */
export function setKeepNotices(on: boolean) {
  writeStored(KEEP_KEY, on ? null : "0");
  keepSubs.forEach((f) => f());
  if (on) saveSoon();
  else void api.noticesSave(null).catch(() => {});
}

// Saved a moment after the last change, and only after the earlier ones were read back: saving
// before would write over them.
let loaded = false;
let saveTimer: number | undefined;
function saveSoon() {
  if (!loaded || !keepingNotices()) return;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    void api.noticesSave(past.length ? historyText(past) : null).catch(() => {});
  }, 1500);
}

/** Puts the notices of earlier runs back under this run's, once (the vault must be open). */
export async function loadPastToasts() {
  if (loaded) return;
  if (!keepingNotices()) {
    loaded = true;
    return;
  }
  let raw: string | null;
  try {
    raw = await api.noticesLoad();
  } catch {
    return; // Locked again, or the database is busy: tried at the next unlock.
  }
  if (loaded) return;
  loaded = true;
  const earlier = parseHistory(raw).map((n, i): Past => ({ ...n, id: -(i + 1), earlier: true }));
  if (earlier.length) {
    past = [...past, ...earlier].slice(0, KEEP_COUNT);
    publishPast();
  }
  if (past.some((p) => !p.earlier)) saveSoon();
}
export function usePastToasts() {
  return useSyncExternalStore(
    (f) => {
      pastSubs.add(f);
      return () => void pastSubs.delete(f);
    },
    () => snap,
  );
}
export function markToastsRead() {
  unread = 0;
  publishPast();
}
export function clearToasts() {
  past = [];
  unread = 0;
  publishPast();
  clearTimeout(saveTimer);
  void api.noticesSave(null).catch(() => {});
}

export function toast(text: string, tone: Tone = "ok", sticky = false, sound?: Sound, action?: ToastAction) {
  playSound(sound ?? (tone === "error" ? "error" : "success"));
  const id = ++nextId;
  past = [{ id, text, tone, at: Date.now() }, ...past].slice(0, KEEP_COUNT);
  unread = Math.min(unread + 1, 99);
  publishPast();
  saveSoon();
  publish([...items.slice(-3), { id, text, tone, action }]);
  // A toast with a button stays longer: there is something to do.
  if (!sticky) later(id, action ? 10_000 : tone === "error" ? 7000 : 4000);
}

/** Pointer or focus on a toast holds it: it is being read. */
const timers = new Map<number, number>();
function later(id: number, ms: number) {
  timers.set(id, window.setTimeout(() => dismiss(id), ms));
}
function hold(id: number) {
  clearTimeout(timers.get(id));
}
function resume(id: number) {
  if (timers.has(id)) later(id, 3000);
}

const FRIENDLY: Record<string, Key> = {
  locked: "ui.error.locked",
  wrongPassword: "ui.error.wrongPassword",
  network: "ui.error.network",
  notFound: "ui.error.notFound",
  crypto: "ui.error.crypto",
  storage: "ui.error.storage",
  roblox: "ui.error.roblox",
  internal: "ui.error.internal",
};

/** User-facing text for an IPC error. Raw Roblox / OS errors stay in voidmanager.log; the UI speaks plain language. */
export function friendly(e: ErrorPayload): string {
  if (e.kind === "roblox" && e.code === "forbidden") return t("ui.error.forbidden");
  const k = FRIENDLY[e.kind];
  return k ? t(k) : e.message || t("ui.error.generic");
}

/** Error toast; a cancelled action (closed window, dismissed Windows Hello) stays quiet. */
export function toastError(e: unknown) {
  const err = asError(e);
  if (err.kind !== "cancelled") toast(friendly(err), "error");
}

/** In place of a screen whose data could not be read: why, and Try again. */
export function LoadFailed({ title, error, busy, onRetry }: { title?: string; error: unknown; busy?: boolean; onRetry: () => void }) {
  return (
    <div className="flex-1 grid place-items-center p-8">
      <div role="alert" className="notice max-w-md" data-tone="attention">
        <div className="flex-[1_1_240px] min-w-0 flex flex-col gap-1">
          {title && <h1 className="section-title">{title}</h1>}
          <p className="alert">{friendly(asError(error))}</p>
        </div>
        <Button size="md" icon="refresh" busy={busy} onClick={onRetry}>{t("common.tryAgain")}</Button>
      </div>
    </div>
  );
}

/** The modal dialog on top, if any. A modal makes everything outside it inert, so the toasts move
 * into it while it is open (they would sit dimmed under it, out of reach, otherwise). */
function useTopModal() {
  const [top, setTop] = useState<HTMLDialogElement | null>(null);
  useEffect(() => {
    let stack = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")];
    setTop(stack.at(-1) ?? null);
    const mo = new MutationObserver((records) => {
      for (const { type, target } of records) {
        if (type !== "attributes" || !(target instanceof HTMLDialogElement)) continue;
        stack = stack.filter((d) => d !== target);
        if (target.matches(":modal")) stack.push(target);
      }
      stack = stack.filter((d) => d.isConnected && d.matches(":modal"));
      setTop(stack.at(-1) ?? null);
    });
    // childList too: a dialog its owner unmounts while open leaves with no change to `open`.
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => mo.disconnect();
  }, []);
  return top;
}

export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => items);
  const reduced = useReducedMotionFlag();
  const away = (isRtl() ? -1 : 1) * 16;
  const top = useTopModal();
  // One container for the toaster's life, moved here rather than portalled anew into each modal:
  // React never sees its parent change, so it never removes a node from where it no longer is.
  const [box] = useState(() => {
    const el = document.createElement("div");
    el.popover = "manual";
    el.dataset.passive = "";
    el.dataset.tauriDragRegion = "false";
    el.className = "toaster flex flex-col items-end gap-2 pointer-events-none";
    return el;
  });
  useEffect(() => () => box.remove(), [box]);
  const newest = list.at(-1)?.id;
  // In the top layer, and raised again for each new toast: above whatever opened since (a menu).
  // A move out of the document hides it, so it is shown again after each move too.
  useLayoutEffect(() => {
    const host = top ?? document.body;
    if (box.parentNode !== host) host.append(box);
    if (box.matches(":popover-open")) box.hidePopover();
    box.showPopover();
  }, [box, top, newest]);
  // Each toast is its own status or alert region: no live region around them (read twice).
  return createPortal(
    <AnimatePresence initial={false}>
      {list.map((item) => (
        <motion.div
          key={item.id}
          layout={reduced ? false : "position"}
          role={item.tone === "error" ? "alert" : "status"}
          className={`toast ${item.tone === "error" ? "toast-error" : ""}`}
          // It rises as a squashed drop and wobbles to rest; it leaves as a drop that shrinks away.
          initial={{ opacity: 0, y: reduced ? 0 : 28, scaleX: reduced ? 1 : 0.7, scaleY: reduced ? 1 : 0.85 }}
          animate={{ opacity: 1, y: 0, scaleX: 1, scaleY: 1, transition: { ...SPRING.snappy, bounce: 0.45, visualDuration: 0.42, opacity: TWEEN.fade } }}
          exit={{ opacity: 0, x: reduced ? 0 : away, scale: reduced ? 1 : 0.6, transition: TWEEN.exit }}
          onPointerEnter={() => hold(item.id)}
          onPointerLeave={() => resume(item.id)}
          onFocus={() => hold(item.id)}
          onBlur={() => resume(item.id)}
        >
          <span aria-hidden="true" className="toast-mark" />
          <span className="flex-1 min-w-0 break-words">{item.text}</span>
          {item.action && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                item.action!.run();
                dismiss(item.id);
              }}
            >
              {item.action.label}
            </button>
          )}
          <IconButton icon="x" size="sm" label={t("common.dismiss")} onClick={() => dismiss(item.id)} />
        </motion.div>
      ))}
    </AnimatePresence>,
    box,
  );
}
