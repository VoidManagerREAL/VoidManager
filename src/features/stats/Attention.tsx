import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type AccountSummary, type Crash, type Favourite } from "../../api";
import { qk } from "../../data";
import { t } from "../../i18n";
import { requestNavigation, browseAs } from "../../app/navigation";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { toast } from "../../ui/Toast";
import { accountName, Avatar } from "../accounts/shared";
import { attention, toCheck } from "./attention";

const SHOWN = 8;

/** Stats' Needs-attention list: accounts that need signing in or checking or keep crashing, and
 * favourites that would launch a signed-out account, each with the step that fixes it. */
export function NeedsAttention({ accounts, crashes, favourites }: { accounts: AccountSummary[]; crashes: Crash[]; favourites: Favourite[] }) {
  const qc = useQueryClient();
  const rows = attention(accounts, crashes, favourites);
  const stale = toCheck(accounts);
  const check = useMutation({
    mutationFn: async (ids: number[]) => ({ started: Date.now(), ids, list: await api.accountsValidate(ids) }),
    onSuccess: ({ started, ids, list }) => {
      qc.setQueryData(qk.accounts, list);
      // Accounts Roblox couldn't be asked about (network, rate limit) keep their old stamp.
      const done = list.filter((a) => ids.includes(a.id) && (a.statusCheckedAt ?? 0) >= started - 1000).length;
      toast(done ? t("accounts.toast.checked", { count: done }) : t("accounts.toast.missed", { count: ids.length }));
    },
  });
  const busy = check.isPending ? check.variables : undefined;

  return (
    <section className="panel stats-section" aria-labelledby="stats-attention">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 id="stats-attention" className="section-title flex-1">{t("attention.title")}</h2>
        {stale.length > 0 && (
          <Button size="sm" icon="refresh" busy={busy !== undefined && busy.length > 1} disabled={check.isPending} onClick={() => check.mutate(stale)}>
            {t("attention.checkAll")}
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="stats-empty attention-clear">
          <Icon name="check" size={14} />
          {t("attention.clear")}
        </p>
      ) : (
        <ul className="attention-list">
          {rows.slice(0, SHOWN).map((r) =>
            r.kind === "account" ? (
              <li key={`a${r.account.id}`} className="attention-row" data-tone={r.score < 50 ? "err" : "warn"}>
                <Avatar account={r.account} size={22} />
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="truncate">{accountName(r.account)}</span>
                  <span className="meta truncate">{r.issues.map((k) => t(k)).join(" · ")}</span>
                </span>
                {r.signIn ? (
                  <Button size="sm" icon="signin" onClick={() => browseAs(r.account.id, "login")}>{t("accounts.detail.signInAgain")}</Button>
                ) : !r.issues.some((k) => k === "health.stale" || k === "health.unchecked") ? (
                  // Only crashes: checking the sign-in fixes nothing, their reasons are in Crash history.
                  <Button size="sm" variant="ghost" icon="alert" onClick={() => requestNavigation("crashes")}>{t("app.nav.crashes")}</Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="refresh"
                    busy={busy?.length === 1 && busy[0] === r.account.id}
                    disabled={check.isPending}
                    onClick={() => check.mutate([r.account.id])}
                  >
                    {t("attention.check")}
                  </Button>
                )}
              </li>
            ) : (
              <li key={`f${r.favourite.id}`} className="attention-row" data-tone="warn">
                <span className="attention-icon" aria-hidden="true"><Icon name="star" size={14} /></span>
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="truncate">{r.favourite.name}</span>
                  <span className="meta truncate">{t("attention.favouriteOut", { out: r.out, of: r.favourite.accountIds.length })}</span>
                </span>
                <Button size="sm" variant="ghost" icon="play" onClick={() => requestNavigation("launch")}>{t("attention.openPlay")}</Button>
              </li>
            ),
          )}
        </ul>
      )}
      {rows.length > SHOWN && (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => requestNavigation("accounts")}>
          {t("attention.more", { n: rows.length - SHOWN })}
        </Button>
      )}
    </section>
  );
}
