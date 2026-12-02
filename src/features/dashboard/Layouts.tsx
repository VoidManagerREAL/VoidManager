import { useState } from "react";
import { api } from "../../api";
import { useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { Popover, useAnchor } from "../../ui/Popover";
import { toast, toastError } from "../../ui/Toast";

const ID = "window-layouts";

/** Window layouts: save where every client window is, put them back with one click (by account, so
 * it works after a restart too). */
export function Layouts({ icons }: { icons: boolean }) {
  const anchor = useAnchor();
  const layouts = useSettings().data?.windowLayouts ?? [];
  const set = useSetSettings();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      const count = await api.layoutSave(n);
      toast(t("layouts.saved", { name: n, count }));
      setName("");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="ghost" size="md" icon="layoutTop" popoverTarget={ID} style={anchor.style} className={icons ? "btn-icon" : ""} aria-label={icons ? t("layouts.title") : undefined} data-tip={t("layouts.hint")}>
        {!icons && t("layouts.title")}
      </Button>
      <Popover id={ID} anchor={anchor.name} placement="below-end" role="dialog" label={t("layouts.title")} className="w-[320px]">
        <div className="flex flex-col gap-2 p-2">
          {layouts.length === 0 ? (
            <p className="text-[13px] text-fg-3 px-1">{t("layouts.none")}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {layouts.map((l) => (
                <li key={l.name} className="flex items-center gap-1">
                  <button
                    type="button"
                    className="flex-1 min-w-0 flex items-center gap-2 rounded-md px-2 py-1.5 text-start hover:bg-[var(--hover)]"
                    onClick={() =>
                      api
                        .layoutApply(l.name)
                        .then((n) => toast(t("layouts.applied", { name: l.name, count: n })))
                        .catch(toastError)
                    }
                  >
                    <Icon name="layoutTop" size={14} className="text-fg-3" />
                    <span className="truncate flex-1">{l.name}</span>
                    <span className="meta">{t("layouts.windows", { count: l.windows.length })}</span>
                  </button>
                  <IconButton icon="trash" size="sm" label={t("automation.remove")} onClick={() => set.mutate({ windowLayouts: layouts.filter((x) => x.name !== l.name) })} />
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex gap-2 pt-1 border-t border-[var(--line)]"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Input className="flex-1" placeholder={t("layouts.name")} aria-label={t("layouts.name")} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <Button size="md" type="submit" busy={busy} disabled={!name.trim()}>{t("layouts.save")}</Button>
          </form>
        </div>
      </Popover>
    </>
  );
}
