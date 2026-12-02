import { useState } from "react";
import { t } from "../../i18n";
import { Chip } from "../../ui/Bits";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { toastError } from "../../ui/Toast";
import { useUiStore } from "../../ui/uiStore";
import { allTags, filterLinks, MAX_LINKS, parseLinks, tagsOf, type SavedLink } from "./linkVault";

/** The link vault: game, server and private-server links you keep, with notes and tags, kept in the
 * encrypted database. "Use" puts one into Play's field. */
export function LinkVaultDialog({ open, onClose, onUse, current }: { open: boolean; onClose: () => void; onUse: (link: string) => void; current: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={t("links.title")} width={600}>
      {open && <Vault onClose={onClose} onUse={onUse} current={current} />}
    </Dialog>
  );
}

const EMPTY = { name: "", link: "", notes: "", tags: "" };

function Vault({ onClose, onUse, current }: { onClose: () => void; onUse: (link: string) => void; current: string }) {
  const store = useUiStore("linkVault", parseLinks);
  const links = store.value ?? [];
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState(EMPTY);
  const shown = filterLinks(links, query, tag);
  const tags = allTags(links);

  const startNew = () => {
    setForm({ ...EMPTY, link: current.trim() });
    setEditing("new");
  };
  const startEdit = (l: SavedLink) => {
    setForm({ name: l.name, link: l.link, notes: l.notes, tags: l.tags.join(", ") });
    setEditing(l.id);
  };
  function saveForm() {
    const link = form.link.trim();
    if (!link) return;
    const entry: SavedLink = {
      id: editing === "new" || editing === null ? `l${Date.now().toString(36)}` : editing,
      name: form.name.trim() || link.slice(0, 80),
      link,
      notes: form.notes,
      tags: tagsOf(form.tags),
      at: Date.now(),
    };
    const next = editing === "new" ? [entry, ...links].slice(0, MAX_LINKS) : links.map((l) => (l.id === entry.id ? entry : l));
    store.save(next).then(() => setEditing(null), toastError);
  }

  if (editing !== null) {
    return (
      <form
        className="dlg-body flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          saveForm();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="label text-fg">{t("links.link")}</span>
          <input className="field mono text-[12px]" required spellCheck={false} maxLength={2048} placeholder={t("links.linkPlaceholder")} value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} data-autofocus />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label text-fg">{t("links.name")}</span>
          <input className="field" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label text-fg">{t("links.tags")}</span>
          <input className="field" maxLength={200} placeholder={t("links.tagsPlaceholder")} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label text-fg">{t("links.notes")}</span>
          <textarea className="field min-h-[72px]" maxLength={1000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</Button>
          <Button variant="primary" type="submit" busy={store.saving}>{t("common.save")}</Button>
        </div>
      </form>
    );
  }

  return (
    <div className="dlg-body flex flex-col gap-3">
      <p className="text-fg-2 text-[13px]">{t("links.intro")}</p>
      <div className="flex gap-2">
        <input className="field flex-1 min-w-0" type="search" placeholder={t("links.search")} aria-label={t("links.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button icon="plus" onClick={startNew} disabled={links.length >= MAX_LINKS}>{t("links.add")}</Button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("links.tags")}>
          {tags.map((tg) => (
            <Chip key={tg} pressed={tag === tg} onClick={() => setTag(tag === tg ? null : tg)}>#{tg}</Chip>
          ))}
        </div>
      )}
      {store.loading ? null : shown.length === 0 ? (
        <p className="text-fg-3 text-[13px] py-2">{links.length ? t("links.noMatch") : t("links.empty")}</p>
      ) : (
        <ul className="link-list">
          {shown.map((l) => (
            <li key={l.id} className="link-row">
              <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                <span className="font-medium truncate">{l.name}</span>
                {l.notes && <span className="meta break-words">{l.notes}</span>}
                {l.tags.length > 0 && <span className="meta">{l.tags.map((x) => `#${x}`).join(" ")}</span>}
              </span>
              <Button
                size="sm"
                icon="play"
                onClick={() => {
                  onUse(l.link);
                  onClose();
                }}
              >
                {t("links.use")}
              </Button>
              <IconButton icon="pencil" size="sm" label={t("links.edit", { name: l.name })} onClick={() => startEdit(l)} />
              <IconButton icon="trash" size="sm" label={t("links.delete", { name: l.name })} onClick={() => store.save(links.filter((x) => x.id !== l.id)).catch(toastError)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
