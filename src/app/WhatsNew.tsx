import { t, type Key } from "../i18n";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Icon, type IconName } from "../ui/Icon";
import { readStored, writeStored } from "../ui/stored";

const KEY = "voidmanager.seenVersion";
const VERSION = import.meta.env.APP_VERSION;
const ITEMS: [IconName, Key][] = [
  ["clock", "whatsNew.automation"],
  ["search", "whatsNew.palette"],
  ["trophy", "whatsNew.stats"],
  ["eye", "whatsNew.streamer"],
  ["bell", "whatsNew.phone"],
  ["star", "whatsNew.more"],
];

/** Whether to show What's new on its own: once after each update (not on a first install, where the
 * tour does that job). Marks this version seen either way. */
export function whatsNewDue(): boolean {
  const seen = readStored(KEY);
  writeStored(KEY, VERSION);
  return seen !== null && seen !== VERSION;
}

/** What this version brings, in a few lines. */
export function WhatsNew({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t("whatsNew.title", { version: VERSION })} width={480}>
      <ul className="dlg-body flex flex-col gap-3">
        {ITEMS.map(([icon, key]) => (
          <li key={key} className="flex gap-3 items-start">
            <span className="grid place-content-center flex-none w-8 h-8 rounded-lg text-accent-text" style={{ background: "color-mix(in srgb, var(--accent) 16%, transparent)" }}>
              <Icon name={icon} size={16} />
            </span>
            <span className="text-[14px] text-fg-2 pt-1.5">{t(key)}</span>
          </li>
        ))}
      </ul>
      <div className="dlg-foot">
        <Button variant="primary" size="md" onClick={onClose}>{t("whatsNew.ok")}</Button>
      </div>
    </Dialog>
  );
}
