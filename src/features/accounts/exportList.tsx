import { save as saveFile } from "@tauri-apps/plugin-dialog";
import { api, type AccountSummary, type Group } from "../../api";
import { useAccounts, useGroups } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { toast, toastError } from "../../ui/Toast";

/** One CSV cell: quoted when it must be, and never read as a formula by a spreadsheet. */
export function cell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The accounts as a CSV (names, ids, status, groups, notes): never a cookie. */
export function accountsCsv(accounts: AccountSummary[], groups: Group[]): string {
  const named = new Map(groups.map((g) => [g.id, g.name]));
  const head = ["username", "display_name", "alias", "user_id", "status", "groups", "favourite", "notes"];
  const rows = accounts.map((a) => [a.username, a.displayName, a.alias, a.userId, a.status, a.groupIds.map((id) => named.get(id) ?? "").filter(Boolean).join("; "), a.favourite ? "yes" : "", a.notes]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Accounts' "Export list": a spreadsheet-ready list of every account, without cookies. */
/** Saves every account as a CSV the user picks (no cookies). */
export async function exportAccountList(accounts: AccountSummary[], groups: Group[]) {
  try {
    const path = await saveFile({ defaultPath: "VoidManager-accounts.csv", filters: [{ name: "CSV", extensions: ["csv"] }] });
    if (!path) return;
    await api.accountsCsvExport(path, accountsCsv(accounts, groups));
    toast(t("common.exported"));
  } catch (e) {
    toastError(e);
  }
}

export function ExportListButton() {
  const accounts = useAccounts().data ?? [];
  const groups = useGroups().data ?? [];
  if (accounts.length === 0) return null;
  return (
    <Button
      variant="ghost"
      size="md"
      icon="accounts"
      data-tip={t("accounts.exportListHint")}
      onClick={async () => {
        try {
          const path = await saveFile({ defaultPath: "VoidManager-accounts.csv", filters: [{ name: "CSV", extensions: ["csv"] }] });
          if (!path) return;
          await api.accountsCsvExport(path, accountsCsv(accounts, groups));
          toast(t("common.exported"));
        } catch (e) {
          toastError(e);
        }
      }}
    >
      {t("accounts.exportList")}
    </Button>
  );
}
