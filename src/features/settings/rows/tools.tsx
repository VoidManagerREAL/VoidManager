import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { open as openFile } from "@tauri-apps/plugin-dialog";
import { join } from "@tauri-apps/api/path";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { api } from "../../../api";
import { useAccounts, useGroups, useSettings, useVault } from "../../../data";
import { t, type Key } from "../../../i18n";
import { requestNavigation } from "../../../app/navigation";
import { Skeleton } from "../../../ui/Bits";
import { Button } from "../../../ui/Button";
import { Dialog } from "../../../ui/Dialog";
import { Icon } from "../../../ui/Icon";
import { toast, toastError } from "../../../ui/Toast";
import { accountsCsv } from "../../accounts/exportList";
import { useRow } from "../kit/rowError";
import { SettingRow } from "../kit/SettingRow";
import { selfTest, webviewVersion, type Check, type Facts } from "../selfTest";
import { batteryModeOn, setBatteryMode } from "../../../app/batteryMode";
import { Switch } from "../../../ui/controls";

/** Settings › Data: every list VoidManager keeps as CSV files in one folder (no cookies, no passwords). */
export function ExportAllRow() {
  return (
    <SettingRow id="exportAll">
      <ExportAll />
    </SettingRow>
  );
}

function ExportAll() {
  const row = useRow();
  const accounts = useAccounts().data ?? [];
  const groups = useGroups().data ?? [];
  const [busy, setBusy] = useState(false);
  async function run() {
    const dir = await openFile({ directory: true, multiple: false, title: t("exportAll.pick") }).catch(row.fail);
    if (!dir) return;
    setBusy(true);
    row.setError(null);
    const date = new Date().toISOString().slice(0, 10);
    try {
      await api.accountsCsvExport(await join(dir, `VoidManager-accounts-${date}.csv`), accountsCsv(accounts, groups));
      await api.playtimeExport(await join(dir, `VoidManager-playtime-${date}.csv`));
      await api.crashesExport(await join(dir, `VoidManager-crash-history-${date}.csv`));
      await api.auditExport(await join(dir, `VoidManager-activity-${date}.csv`));
      row.setResult(t("exportAll.done", { n: 4 }));
    } catch (e) {
      row.fail(e);
    } finally {
      setBusy(false);
    }
  }
  return <Button size="md" icon="download" busy={busy} onClick={() => !busy && void run()}>{t("exportAll.button")}</Button>;
}

const CHECK_TEXT: Record<string, { ok: Key; bad: Key }> = {
  roblox: { ok: "selfTest.robloxOk", bad: "selfTest.robloxBad" },
  robloxVersion: { ok: "selfTest.versionOk", bad: "selfTest.versionBad" },
  multi: { ok: "selfTest.multiOk", bad: "selfTest.multiBad" },
  webview: { ok: "selfTest.webviewOk", bad: "selfTest.webviewBad" },
  signedOut: { ok: "selfTest.signedOutOk", bad: "selfTest.signedOutBad" },
  recovery: { ok: "selfTest.recoveryOk", bad: "selfTest.recoveryBad" },
  watch: { ok: "selfTest.watchOk", bad: "selfTest.watchBad" },
  backups: { ok: "selfTest.backupsOk", bad: "selfTest.backupsBad" },
};

function fixIt(c: Check, close: () => void) {
  close();
  if (c.fix === "accounts") requestNavigation("accounts");
  else if (c.fix === "multi") requestNavigation("launch");
  else if (c.fix === "roblox") requestNavigation("settings", "launching");
  else if (c.fix) requestNavigation("settings", c.fix);
}

function SelfTestList({ onClose }: { onClose: () => void }) {
  const accounts = useAccounts().data;
  const settings = useSettings().data;
  const vault = useVault().data;
  const roblox = useQuery({ queryKey: ["robloxClient"], queryFn: api.robloxClient, staleTime: 0 }).data;
  const multi = useQuery({ queryKey: ["multiInstance"], queryFn: api.multiInstanceStatus, staleTime: 0 }).data;
  const backup = useQuery({ queryKey: ["autoBackup"], queryFn: api.autoBackupGet }).data;
  if (!accounts || !settings || !vault || !roblox || !multi || !backup) return <div className="dlg-body flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={40} />)}</div>;
  const facts: Facts = {
    robloxPath: roblox.path,
    robloxOutdated: roblox.outdated,
    multiActive: multi.active,
    multiBlocked: multi.blockedBy.length,
    vaultMode: vault.mode,
    hasRecovery: vault.hasRecovery,
    signInWatch: settings.signInWatch,
    autoBackupDays: backup.everyDays,
    signedOut: accounts.filter((a) => a.status === "invalid" || a.status === "challenged").length,
    webview: webviewVersion(navigator.userAgent),
  };
  const checks = selfTest(facts);
  const line = (c: Check) => t(c.ok ? CHECK_TEXT[c.id]!.ok : CHECK_TEXT[c.id]!.bad, { n: facts.signedOut, v: facts.webview ?? "?" });
  const problems = checks.filter((c) => !c.ok && !c.soft).length;
  const copy = () =>
    writeText([`VoidManager self-test (${new Date().toISOString()})`, ...checks.map((c) => `${c.ok ? "OK  " : c.soft ? "TIP " : "FAIL"} ${line(c)}`)].join("\n")).then(() => toast(t("selfTest.copied")), toastError);
  return (
    <div className="dlg-body flex flex-col gap-3">
      <p className={problems ? "alert" : "text-fg-2"}>{problems ? t("selfTest.problems", { n: problems }) : t("selfTest.allGood")}</p>
      <ul className="flex flex-col">
        {checks.map((c) => (
          <li key={c.id} className="selftest-row" data-state={c.ok ? "ok" : c.soft ? "tip" : "bad"}>
            <Icon name={c.ok ? "check" : c.soft ? "info" : "alert"} size={15} className="selftest-icon" />
            <span className="flex-1 min-w-0 text-[13px]">{line(c)}</span>
            {!c.ok && c.fix && <Button size="sm" onClick={() => fixIt(c, onClose)}>{t("selfTest.fix")}</Button>}
          </li>
        ))}
      </ul>
      <div className="flex justify-between gap-2">
        <Button icon="copy" onClick={copy}>{t("selfTest.copy")}</Button>
        <Button variant="primary" onClick={onClose} data-autofocus>{t("common.done")}</Button>
      </div>
    </div>
  );
}

/** Settings › About: VoidManager checks what it needs on this PC, each problem with a way to fix it. */
export function SelfTestRow() {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow id="selfTest">
      <Button size="md" icon="shield" onClick={() => setOpen(true)}>{t("selfTest.run")}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("selfTest.title")} width={520}>
        {open && <SelfTestList onClose={() => setOpen(false)} />}
      </Dialog>
    </SettingRow>
  );
}

/** Settings › Performance: Max alts while unplugged, and back to what was there on power. */
export function BatteryModeRow() {
  const [on, setOn] = useState(batteryModeOn);
  return (
    <SettingRow id="batteryMode">
      <Switch
        label={t("battery.title")}
        checked={on}
        onChange={(v) => {
          setBatteryMode(v);
          setOn(v);
        }}
      />
    </SettingRow>
  );
}
