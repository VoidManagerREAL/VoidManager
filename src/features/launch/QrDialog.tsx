import { useEffect, useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { toast, toastError } from "../../ui/Toast";
import { QrSvg } from "../remote/PairDialog";

type Ask = { link: string; title: string };
const subs = new Set<(a: Ask) => void>();

/** Shows `link` as a QR code, to open it on a phone (a game or server link anyone can open). */
export function showQr(link: string, title: string) {
  subs.forEach((f) => f({ link, title }));
}

/** Where showQr's dialog draws (once, in the shell). */
export function QrHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const f = (a: Ask) => {
      setAsk(a);
      setOpen(true);
    };
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={ask?.title ?? ""} width={340}>
      {ask && (
        <div className="dlg-body flex flex-col items-center gap-3">
          <div className="rounded-xl overflow-hidden">
            <QrSvg value={ask.link} size={232} />
          </div>
          <p className="text-[13px] text-fg-2 text-center">{t("share.qrHint")}</p>
          <p className="mono text-xs text-fg-3 break-all text-center selectable">{ask.link}</p>
          <Button size="md" icon="copy" onClick={() => writeText(ask.link).then(() => toast(t("share.copied")), toastError)}>{t("share.copyLink")}</Button>
        </div>
      )}
    </Dialog>
  );
}
