import "./packs.css";
import { useState } from "react";
import { useSetSettings, useSettings } from "../../data";
import { t, type Key } from "../../i18n";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";
import { isPack, packPatch, PACKS, type Pack } from "./packs";

const ICONS: Record<Pack, "clock" | "grid" | "monitor" | "gauge"> = { afk: "clock", multibox: "grid", main: "monitor", lowEnd: "gauge" };

/** Setup packs: pick how you play, and VoidManager sets everything for it at once. */
export function SetupPacks() {
  const [open, setOpen] = useState(false);
  const s = useSettings().data;
  const set = useSetSettings();
  if (!s) return null;
  const apply = (p: Pack) =>
    set
      .mutateAsync(packPatch(p, s))
      .then(() => {
        toast(t("packs.applied", { name: t(`packs.${p}` as Key) }));
        setOpen(false);
      })
      .catch(toastError);
  return (
    <>
      <Button size="md" icon="bolt" onClick={() => setOpen(true)}>
        {t("packs.title")}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("packs.title")} width={520}>
        <p className="text-[13px] text-fg-2 mb-3">{t("packs.hint")}</p>
        <ul className="packs">
          {PACKS.map((p) => {
            const on = isPack(p, s);
            return (
              <li key={p}>
                <button type="button" className="pack" data-on={on || undefined} onClick={() => void apply(p)}>
                  <span className="pack-icon" aria-hidden="true">
                    <Icon name={ICONS[p]} size={18} />
                  </span>
                  <span className="flex flex-col min-w-0 text-start">
                    <span className="font-medium">{t(`packs.${p}` as Key)}</span>
                    <span className="text-[12.5px] text-fg-2">{t(`packs.${p}Hint` as Key)}</span>
                  </span>
                  {on && <span className="pack-on">{t("packs.current")}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </Dialog>
    </>
  );
}
