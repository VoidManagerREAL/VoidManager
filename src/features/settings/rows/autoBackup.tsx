import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { api, asError, events, type AutoBackupStatus } from "../../../api";
import { fmtDate, t } from "../../../i18n";
import { Skeleton } from "../../../ui/Bits";
import { Button } from "../../../ui/Button";
import { Segmented } from "../../../ui/controls";
import { Dialog } from "../../../ui/Dialog";
import { Select } from "../../../ui/Field";
import { friendly } from "../../../ui/Toast";
import { ago } from "../../accounts/shared";
import { PasswordForm } from "../../vault/PasswordDialog";
import { useOpenCount } from "../../vault/useOpenCount";
import { useRow } from "../kit/rowError";
import { SettingRow } from "../kit/SettingRow";

const QK = ["autoBackup"] as const;
const EVERY = [1, 3, 7] as const;
const KEEP = ["3", "5", "10", "20", "50"] as const;

function everyLabel(days: number) {
  return days === 1 ? t("autoBackup.daily") : days === 7 ? t("autoBackup.weekly") : t("autoBackup.everyDays", { n: days });
}

/** Sets them up or changes them: how often, how many, where, and (the first time, or when asked)
 * a password of their own; "confirm it's you" is the backend's to ask, as for an export. */
function SetupForm({ status, onClose }: { status: AutoBackupStatus; onClose: () => void }) {
  const row = useRow();
  const qc = useQueryClient();
  const master = row.ctx.vault.mode === "master";
  const on = status.everyDays > 0;
  const [every, setEvery] = useState<number>(on ? status.everyDays : 3);
  const [keep, setKeep] = useState(String(on ? status.keep : 10));
  const [folder, setFolder] = useState<string | null>(status.defaultFolder ? null : status.folder);
  const [newPassword, setNewPassword] = useState(!status.hasPassword);
  const [busy, setBusy] = useState(false);
  const folderChanges = (folder ?? null) !== (status.defaultFolder ? null : status.folder);
  // The backend asks to confirm only for these; a master password is then typed here.
  const confirms = !on || newPassword || folderChanges;
  async function pick() {
    const path = await openFile({ directory: true, multiple: false, title: t("autoBackup.pickFolder") }).catch(row.fail);
    if (path) setFolder(path);
  }
  return (
    <PasswordForm
      text={
        <div className="flex flex-col gap-4">
          <p className="text-fg-2">{t("autoBackup.setupText")}</p>
          <div className="flex flex-col gap-1.5">
            <span className="label text-fg">{t("autoBackup.how")}</span>
            <Segmented label={t("autoBackup.how")} value={every} options={EVERY.map((d) => ({ value: d, label: everyLabel(d) }))} onChange={setEvery} />
          </div>
          <label className="flex items-center justify-between gap-3">
            <span className="label text-fg">{t("autoBackup.keep")}</span>
            <Select value={keep} onChange={setKeep} options={KEEP.map((k) => ({ value: k, label: t("autoBackup.keepN", { n: k }) }))} className="w-44" />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="label text-fg">{t("autoBackup.folder")}</span>
            <div className="flex items-center gap-2">
              <span className="well mono text-[12px] break-all px-2.5 py-1.5 flex-1 min-w-0 selectable">{folder ?? status.folder}</span>
              <Button size="sm" onClick={() => void pick()}>{t("autoBackup.changeFolder")}</Button>
              {folder && <Button size="sm" variant="ghost" onClick={() => setFolder(null)}>{t("autoBackup.defaultFolder")}</Button>}
            </div>
            <span className="text-[12px] text-fg-3">{t("autoBackup.folderHint")}</span>
          </div>
          {status.hasPassword && (
            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="cb mt-0.5" checked={newPassword} onChange={(e) => setNewPassword(e.target.checked)} />
              <span className="font-medium">{t("autoBackup.newPassword")}</span>
            </label>
          )}
        </div>
      }
      submitLabel={on ? t("common.save") : t("autoBackup.turnOn")}
      current={master && confirms}
      currentLabel={t("settings.masterPassword")}
      next={newPassword}
      nextLabel={t("settings.backupPassword")}
      minLength={12}
      onSubmit={async ({ current, next }) => {
        const s = await api.autoBackupSet(every, Number(keep), folder, newPassword ? next : null, master && confirms ? current : undefined);
        qc.setQueryData(QK, s);
      }}
      onDone={() => {
        row.setResult(on ? t("autoBackup.saved") : t("autoBackup.started"));
        onClose();
      }}
      onCancel={() => !busy && onClose()}
      onBusy={setBusy}
    />
  );
}

function AutoBackupControl() {
  const row = useRow();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: QK, queryFn: api.autoBackupGet });
  const [setup, setSetup] = useState(false);
  const opened = useOpenCount(setup);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const off = events.onBackupChanged(() => void qc.invalidateQueries({ queryKey: QK }));
    return () => void off.then((f) => f());
  }, [qc]);
  const s = q.data;
  if (!s) return q.isError ? <span className="alert">{friendly(asError(q.error))}</span> : <Skeleton width={180} height={30} />;
  const on = s.everyDays > 0;
  const runNow = () => {
    setRunning(true);
    row.setError(null);
    api
      .autoBackupRun()
      .then((n) => row.setResult(t("settings.exported", { count: n })), row.fail)
      .finally(() => {
        setRunning(false);
        void qc.invalidateQueries({ queryKey: QK });
      });
  };
  const turnOff = () => {
    row.setError(null);
    api.autoBackupSet(0, s.keep, s.defaultFolder ? null : s.folder, null).then((n) => {
      qc.setQueryData(QK, n);
      row.setResult(t("autoBackup.off"));
    }, row.fail);
  };
  return (
    <>
      {on ? (
        <>
          <Button size="md" icon="refresh" busy={running} onClick={() => !running && runNow()}>{t("autoBackup.now")}</Button>
          <Button size="md" onClick={() => api.autoBackupOpen().catch(row.fail)}>{t("common.open")}</Button>
          <Button size="md" onClick={() => setSetup(true)}>{t("autoBackup.change")}</Button>
          <Button size="md" variant="ghost" onClick={turnOff}>{t("autoBackup.turnOff")}</Button>
        </>
      ) : (
        <Button size="md" icon="database" onClick={() => setSetup(true)}>{t("autoBackup.setUp")}</Button>
      )}
      <Dialog open={setup} onClose={() => setSetup(false)} title={t("autoBackup.title")} width={500}>
        {setup && <SetupForm key={opened} status={s} onClose={() => setSetup(false)} />}
      </Dialog>
    </>
  );
}

/** What the row says under its title: off, or how often, the last one and the next. */
function AutoBackupDetail() {
  const s = useQuery({ queryKey: QK, queryFn: api.autoBackupGet }).data;
  if (!s || s.everyDays === 0) return null;
  return (
    <span className="flex flex-col gap-0.5 text-[13px]">
      <span className="text-fg-2">
        {everyLabel(s.everyDays)} · {t("autoBackup.keepN", { n: s.keep })}
        {s.lastAt != null && <> · <span title={fmtDate(s.lastAt)}>{t("autoBackup.last", { when: ago(s.lastAt), n: s.lastCount })}</span></>}
      </span>
      {s.lastError && <span className="alert">{t("autoBackup.failed", { why: s.lastError })}</span>}
      {!s.lastError && s.nextAt != null && s.nextAt > Date.now() && <span className="text-fg-3">{t("autoBackup.next", { when: fmtDate(s.nextAt, { dateStyle: "medium", timeStyle: "short" }) })}</span>}
    </span>
  );
}

export function AutoBackupRow() {
  return (
    <SettingRow id="autoBackup" detail={<AutoBackupDetail />}>
      <AutoBackupControl />
    </SettingRow>
  );
}
