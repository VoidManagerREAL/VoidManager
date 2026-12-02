import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { save as saveFile } from "@tauri-apps/plugin-dialog";
import { api, asError, type AuditEntry } from "../../../api";
import { fmtDate, t, type Key } from "../../../i18n";
import { Skeleton } from "../../../ui/Bits";
import { Button } from "../../../ui/Button";
import { Segmented } from "../../../ui/controls";
import { Dialog } from "../../../ui/Dialog";
import { Icon, type IconName } from "../../../ui/Icon";
import { friendly } from "../../../ui/Toast";
import { ago } from "../../accounts/shared";
import { useRow } from "../kit/rowError";
import { SettingRow } from "../kit/SettingRow";

/** How each kind of entry reads. `warn`: worth a second look (a wrong password, a secret shown). */
const KINDS: Record<string, { key: Key; icon: IconName; warn?: boolean; count?: boolean }> = {
  "vault.unlocked": { key: "audit.vaultUnlocked", icon: "lock" },
  "vault.unlockFailed": { key: "audit.vaultUnlockFailed", icon: "alert", warn: true },
  "vault.recovered": { key: "audit.vaultRecovered", icon: "lock", warn: true },
  "vault.recoverFailed": { key: "audit.vaultRecoverFailed", icon: "alert", warn: true },
  "vault.recoveryCreated": { key: "audit.vaultRecoveryCreated", icon: "shield" },
  "confirm.failed": { key: "audit.confirmFailed", icon: "alert", warn: true },
  "account.added": { key: "audit.accountAdded", icon: "plus" },
  "accounts.removed": { key: "audit.accountsRemoved", icon: "trash" },
  "accounts.restored": { key: "audit.accountsRestored", icon: "refresh", count: true },
  "localApi.token": { key: "audit.localApiToken", icon: "shield" },
  "watch.change": { key: "audit.watchChange", icon: "eye" },
  "rule.fired": { key: "audit.ruleFired", icon: "bolt" },
  "rule.approved": { key: "audit.ruleApproved", icon: "shield", warn: true },
  "account.signedOut": { key: "audit.accountSignedOut", icon: "alert", warn: true },
  "account.otherUser": { key: "audit.accountOtherUser", icon: "alert", warn: true },
  "cookie.revealed": { key: "audit.cookieRevealed", icon: "eye", warn: true },
  "cookie.copied": { key: "audit.cookieCopied", icon: "copy", warn: true },
  "cookies.exported": { key: "audit.cookiesExported", icon: "download", warn: true, count: true },
  "backup.exported": { key: "audit.backupExported", icon: "download", count: true },
  "backup.imported": { key: "audit.backupImported", icon: "upload", count: true },
  "backup.auto": { key: "audit.backupAuto", icon: "database", count: true },
  "backup.autoFailed": { key: "audit.backupAutoFailed", icon: "alert", warn: true },
  "backup.autoOn": { key: "audit.backupAutoOn", icon: "database", warn: true },
  "backup.autoOff": { key: "audit.backupAutoOff", icon: "database" },
  "remote.paired": { key: "audit.remotePaired", icon: "globe", warn: true },
  "remote.revoked": { key: "audit.remoteRevoked", icon: "globe" },
};
const MODES: Record<string, Key> = { password: "audit.modePassword", master: "audit.modeMaster", windows: "audit.modeWindows" };
const ROLES: Record<string, Key> = { readonly: "audit.roleReadonly", control: "audit.roleControl" };

/** An entry's line and what it was about (pure but for `t`). */
export function describe(e: AuditEntry): { title: string; detail: string; icon: IconName; warn: boolean } {
  if (e.kind === "vault.mode") return { title: t(MODES[e.detail] ?? "audit.modePassword"), detail: "", icon: "shield", warn: true };
  const k = KINDS[e.kind];
  if (!k) return { title: e.kind, detail: e.detail, icon: "info", warn: false };
  if (k.count) return { title: t(k.key, { n: e.detail || "0" }), detail: "", icon: k.icon, warn: !!k.warn };
  if (e.kind === "backup.autoOn") {
    const n = Number(e.detail);
    return { title: t(k.key), detail: n === 1 ? t("autoBackup.daily") : n === 7 ? t("autoBackup.weekly") : t("autoBackup.everyDays", { n }), icon: k.icon, warn: true };
  }
  if (e.kind === "remote.paired") return { title: t(k.key), detail: ROLES[e.detail] ? t(ROLES[e.detail]) : "", icon: k.icon, warn: true };
  return { title: t(k.key), detail: e.detail, icon: k.icon, warn: !!k.warn };
}

function ActivityList({ onClose }: { onClose: () => void }) {
  const row = useRow();
  const [only, setOnly] = useState<"all" | "warn">("all");
  const [saved, setSaved] = useState<string | null>(null);
  const log = useQuery({ queryKey: ["audit"], queryFn: api.auditList, staleTime: 0 });
  const rows = (log.data ?? []).map((e) => ({ e, ...describe(e) })).filter((r) => only === "all" || r.warn);
  async function exportCsv() {
    const date = new Date().toISOString().slice(0, 10);
    const path = await saveFile({ defaultPath: `VoidManager-activity-${date}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }] }).catch(row.fail);
    if (!path) return;
    await api.auditExport(path).then(() => setSaved(t("audit.exported")), row.fail);
  }
  return (
    <div className="dlg-body flex flex-col gap-4">
      <p className="text-fg-2 text-[13px]">{t("audit.intro")}</p>
      <Segmented
        label={t("audit.show")}
        value={only}
        options={[{ value: "all", label: t("audit.all") }, { value: "warn", label: t("audit.warnings") }]}
        onChange={setOnly}
      />
      {log.isPending ? (
        <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={36} />)}</div>
      ) : log.isError ? (
        <p className="alert">{friendly(asError(log.error))}</p>
      ) : rows.length === 0 ? (
        <p className="text-fg-3 text-[13px]">{t(only === "warn" ? "audit.noWarnings" : "audit.empty")}</p>
      ) : (
        <ul className="audit-list">
          {rows.map(({ e, title, detail, icon, warn }) => (
            <li key={e.id} className="audit-row" data-warn={warn || undefined}>
              <span className="audit-icon" aria-hidden="true"><Icon name={icon} size={14} /></span>
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="break-words">{title}</span>
                {detail && <span className="meta break-words selectable">{detail}</span>}
              </span>
              <time className="meta flex-none" dateTime={new Date(e.at).toISOString()} title={fmtDate(e.at)}>{ago(e.at)}</time>
            </li>
          ))}
        </ul>
      )}
      {saved && <p className="text-fg-2 text-[13px]" role="status">{saved}</p>}
      <div className="flex justify-between gap-2">
        <Button icon="download" disabled={!log.data?.length} onClick={() => void exportCsv()}>{t("audit.export")}</Button>
        <Button variant="primary" onClick={onClose} data-autofocus>{t("common.done")}</Button>
      </div>
    </div>
  );
}

/** Settings › Security: what was done with the vault and its secrets on this PC. */
export function ActivityLogRow() {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow id="activityLog">
      <Button size="md" icon="clock" onClick={() => setOpen(true)}>{t("audit.view")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("audit.title")} width={560}>
        {open && <ActivityList onClose={() => setOpen(false)} />}
      </Dialog>
    </SettingRow>
  );
}
