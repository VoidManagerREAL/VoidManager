import "./game-notes.css";
import { useEffect, useState } from "react";
import { useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Icon } from "../../ui/Icon";

/** Your own notes for the game Play is aimed at (codes, strategies, links), kept per place in the
 * settings and saved when the field is left. */
export function GameNotes({ placeId, name }: { placeId: number | null; name?: string }) {
  const notes = useSettings().data?.gameNotes ?? {};
  const set = useSetSettings({ quiet: true });
  const saved = placeId === null ? "" : (notes[String(placeId)] ?? "");
  const [text, setText] = useState(saved);
  const [open, setOpen] = useState(saved !== "");
  useEffect(() => {
    setText(saved);
    setOpen(saved !== "");
  }, [placeId, saved]);
  if (placeId === null) return null;
  const save = () => {
    if (text.trim() === saved) return;
    const next = { ...notes, [String(placeId)]: text.trim() };
    if (!text.trim()) delete next[String(placeId)];
    set.mutate({ gameNotes: next });
  };
  return (
    <div className="game-notes">
      <button type="button" className="game-notes-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="pencil" size={13} />
        <span className="truncate">{name ? t("notes.forGame", { name }) : t("notes.title")}</span>
        {saved && !open && <span className="meta truncate flex-1 min-w-0">· {saved.split("\n")[0]}</span>}
        <Icon name="chevron" size={12} className={open ? "rotate-180 ms-auto" : "ms-auto"} />
      </button>
      {open && (
        <textarea
          className="field game-notes-text"
          rows={3}
          maxLength={2000}
          placeholder={t("notes.placeholder")}
          aria-label={t("notes.title")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
        />
      )}
    </div>
  );
}
