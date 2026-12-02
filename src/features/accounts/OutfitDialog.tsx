import { useState } from "react";
import { api, type AccountSummary } from "../../api";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { toast, toastError } from "../../ui/Toast";
import { AccountPicker } from "../launch/AccountPicker";
import { accountName } from "./shared";

/** Copies one account's outfit (body type, scales, colours, and every item the others own of it)
 * to the accounts picked. */
export function OutfitDialog({ from, accounts, onClose }: { from: AccountSummary | null; accounts: AccountSummary[]; onClose: () => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const others = accounts.filter((a) => a.id !== from?.id && a.status === "valid");
  const run = async () => {
    if (!from) return;
    setBusy(true);
    try {
      const results = await api.outfitCopy(from.id, picked);
      const failed = results.filter((r) => r.error);
      const missing = results.reduce((n, r) => n + r.missing, 0);
      if (failed.length) toast(t("outfit.failed", { count: failed.length, n: failed.length, why: failed[0]!.error ?? "" }), "error");
      else toast(missing ? t("outfit.doneMissing", { count: missing, n: missing }) : t("outfit.done", { count: results.length, n: results.length }));
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={from !== null} onClose={onClose} title={from ? t("outfit.title", { name: accountName(from) }) : ""} width={480}>
      <div className="dlg-body flex flex-col gap-3">
        <p className="text-fg-2">{t("outfit.lead")}</p>
        {others.length ? (
          <AccountPicker variant="chips" accounts={others} picked={picked} onPicked={setPicked} label={t("outfit.to")} />
        ) : (
          <p className="text-fg-3">{t("outfit.nobody")}</p>
        )}
      </div>
      <div className="dlg-foot">
        <Button onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="primary" icon="copy" busy={busy} disabled={!picked.length || busy} onClick={() => void run()}>
          {t("outfit.copy", { count: picked.length, n: picked.length })}
        </Button>
      </div>
    </Dialog>
  );
}
