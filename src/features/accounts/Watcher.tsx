import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type AccountWatch, type AuditEntry } from "../../api";
import { useAccounts, useSetSettings, useSettings } from "../../data";
import { fmtNum, t } from "../../i18n";
import { Skeleton } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Switch } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Select } from "../../ui/Field";
import { toast, toastError } from "../../ui/Toast";
import { accountName, ago, Avatar } from "./shared";

const QK = ["accountWatch"] as const;
const EVERY = [15, 30, 60, 120, 360, 720];
/** Changes shown under the table (the activity log keeps them all). */
const RECENT = 12;

/** Accounts › Watcher: the account watcher's settings, its last look at every account (banned or
 * not, Robux, friend requests) and the changes it found lately. Run by `account_watch.rs`. */
/** How many accounts the watcher last found banned. */
export function useBannedCount() {
  return useQuery({ queryKey: QK, queryFn: api.accountWatchList, staleTime: 60_000 }).data?.filter((r) => r.banned).length ?? 0;
}

/** The watcher, opened from Accounts' More menu. */
export function WatcherDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useSettings().data;
  if (!settings) return null;
  return (
    <Dialog open={open} onClose={onClose} title={t("watch.title")} width={820}>
      {open && <Watcher w={settings.accountWatch} />}
    </Dialog>
  );
}

function Watcher({ w }: { w: AccountWatch }) {
  const qc = useQueryClient();
  const set = useSetSettings();
  const accounts = useAccounts().data ?? [];
  const rows = useQuery({ queryKey: QK, queryFn: api.accountWatchList }).data;
  const log = useQuery({ queryKey: ["audit"], queryFn: api.auditList }).data ?? [];
  const recent = log.filter((e: AuditEntry) => e.kind === "watch.change").slice(0, RECENT);
  const [busy, setBusy] = useState(false);
  const save = (p: Partial<AccountWatch>) => set.mutate({ accountWatch: { ...w, ...p } });
  const runNow = async () => {
    setBusy(true);
    try {
      const n = await api.accountWatchRun();
      toast(n ? t("watch.found", { n: fmtNum(n) }) : t("watch.nothing"), "ok");
      await Promise.all([qc.invalidateQueries({ queryKey: QK }), qc.invalidateQueries({ queryKey: ["audit"] })]);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const last = rows?.reduce((m, r) => Math.max(m, r.checkedAt), 0) ?? 0;
  return (
    <div className="dlg-body flex flex-col gap-4">
      <p className="text-[13px] text-fg-2">{t("watch.hint")}</p>
      <div className="flex items-center gap-x-5 gap-y-2.5 flex-wrap">
        <span className="flex items-center gap-2 text-[13px]"><Switch label={t("watch.on")} checked={w.enabled} onChange={(enabled) => save({ enabled })} /><span aria-hidden="true">{t("watch.on")}</span></span>
        <span className="flex items-center gap-2 text-[13px]">
          {t("watch.every")}
          <Select<string>
            aria-label={t("watch.every")}
            value={String(w.everyMin)}
            disabled={!w.enabled}
            onChange={(v) => save({ everyMin: Number(v) })}
            options={EVERY.map((m) => ({ value: String(m), label: m < 60 ? t("watch.minutes", { n: m }) : t("watch.hours", { n: m / 60 }) }))}
          />
        </span>
        <span className="flex items-center gap-2 text-[13px]"><Switch label={t("watch.robux")} checked={w.robux} disabled={!w.enabled} onChange={(robux) => save({ robux })} /><span aria-hidden="true">{t("watch.robux")}</span></span>
        <span className="flex items-center gap-2 text-[13px]"><Switch label={t("watch.requests")} checked={w.friendRequests} disabled={!w.enabled} onChange={(friendRequests) => save({ friendRequests })} /><span aria-hidden="true">{t("watch.requests")}</span></span>
        <Button size="sm" icon="refresh" className="ms-auto" busy={busy} onClick={() => void runNow()}>{t("watch.now")}</Button>
      </div>
      {!rows ? (
        <Skeleton className="h-40" />
      ) : rows.length === 0 ? (
        <p className="stats-empty">{t("watch.none")}</p>
      ) : (
        <div className="scroll max-h-[46vh]">
          <table className="watch-table">
            <thead>
              <tr>
                <th scope="col" className="text-start">{t("watch.account")}</th>
                <th scope="col" className="text-start">{t("watch.state")}</th>
                <th scope="col" className="text-end">{t("watch.robuxCol")}</th>
                <th scope="col" className="text-end">{t("watch.requestsCol")}</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const r = rows.find((x) => x.accountId === a.id);
                return (
                  <tr key={a.id}>
                    <td>
                      <span className="flex items-center gap-2 min-w-0">
                        <Avatar account={a} size={24} />
                        <span className="truncate font-medium">{accountName(a)}</span>
                      </span>
                    </td>
                    <td>{!r ? <span className="meta">{t("watch.notYet")}</span> : r.banned ? <span className="tag" style={{ color: "var(--attention)" }}>{t("watch.banned")}</span> : <span className="meta">{t("watch.ok")}</span>}</td>
                    <td className="text-end tabular-nums">{r?.robux == null ? "–" : fmtNum(r.robux)}</td>
                    <td className="text-end tabular-nums">{r?.friendRequests == null ? "–" : fmtNum(r.friendRequests)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {last > 0 && <p className="meta">{t("watch.last", { when: ago(last) })}</p>}
      <section className="flex flex-col gap-1.5" aria-labelledby="watch-recent">
        <h3 id="watch-recent" className="text-[13px] font-semibold">{t("watch.recent")}</h3>
        {recent.length === 0 ? (
          <p className="meta">{t("watch.noChanges")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-[13px]">
            {recent.map((e) => (
              <li key={e.id} className="flex gap-2">
                <span className="meta flex-none w-24">{ago(e.at)}</span>
                <span className="min-w-0">{e.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
