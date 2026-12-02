import { useEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import { Dialog } from "../../ui/Dialog";
import { useUiStore } from "../../ui/uiStore";

const KEY = "scratchpad";
const MAX = 20_000;
const SAVE_AFTER_MS = 600;

/** A quick notes pad, one key away (Ctrl+J or the command palette). Kept encrypted in VoidManager's
 * database (`ui_store`), so it can hold codes and links; saved as you type. */
export function Scratchpad({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useUiStore(KEY, (raw) => (typeof raw === "string" ? raw.slice(0, MAX) : ""));
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const value = text ?? store.value ?? "";
  // Unsaved words are saved when the pad closes.
  const flush = () => {
    window.clearTimeout(timer.current);
    if (text !== null && text !== store.value) void store.save(text);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <Dialog
      open={open}
      onClose={() => {
        flush();
        onClose();
      }}
      title={t("scratch.title")}
      width={560}
    >
      <div className="dlg-body flex flex-col gap-2">
        <textarea
          className="field min-h-[300px] font-mono text-[13px] leading-relaxed resize-y"
          aria-label={t("scratch.title")}
          placeholder={t("scratch.placeholder")}
          value={value}
          maxLength={MAX}
          disabled={store.loading}
          autoFocus
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => void store.save(v), SAVE_AFTER_MS);
          }}
        />
        <p className="meta">{store.error ? t("scratch.locked") : store.saving ? t("scratch.saving") : t("scratch.hint")}</p>
      </div>
    </Dialog>
  );
}
