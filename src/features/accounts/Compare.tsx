import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, asError, type AccountSummary } from "../../api";
import { useAccounts } from "../../data";
import { fmtNum, t } from "../../i18n";
import { Skeleton } from "../../ui/Bits";
import { Button } from "../../ui/Button";
import { Segmented } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { friendly, toastError } from "../../ui/Toast";
import { placeOf } from "../launch/target";
import { accountName, ago, Avatar } from "./shared";

type Tab = "groups" | "friends" | "badges" | "items" | "requests";
const MAX = 30;

/** The accounts a comparison looks at: signed in first, then the rest, at most MAX. */
const pick = (accounts: AccountSummary[]) =>
  [...accounts].sort((a, b) => Number(b.status === "valid") - Number(a.status === "valid") || a.sortOrder - b.sortOrder).slice(0, MAX);

/** Accounts › Across accounts: which groups each account is in (and the Robux in those it owns), which
 * are friends with each other, who has which badges in a game, who owns an item, and the friend
 * requests waiting for any of them. */
/** Across accounts, opened from Accounts' More menu. */
export function CompareDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const accounts = useAccounts().data ?? [];
  return (
    <Dialog open={open} onClose={onClose} title={t("compare.title")} width={860}>
      {open && <Compare accounts={pick(accounts)} />}
    </Dialog>
  );
}

function Compare({ accounts }: { accounts: AccountSummary[] }) {
  const [tab, setTab] = useState<Tab>("groups");
  return (
    <div className="dlg-body flex flex-col gap-3">
      <Segmented
        label={t("compare.title")}
        value={tab}
        options={[
          { value: "groups", label: t("compare.groups") },
          { value: "friends", label: t("compare.friends") },
          { value: "badges", label: t("compare.badges") },
          { value: "items", label: t("compare.items") },
          { value: "requests", label: t("compare.requests") },
        ]}
        onChange={setTab}
      />
      {tab === "groups" && <Groups accounts={accounts} />}
      {tab === "friends" && <Friends accounts={accounts} />}
      {tab === "badges" && <Badges accounts={accounts} />}
      {tab === "items" && <Items accounts={accounts} />}
      {tab === "requests" && <Requests accounts={accounts} />}
    </div>
  );
}

function Loading() {
  return <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} height={28} />)}</div>;
}
function Failed({ error }: { error: unknown }) {
  return <p className="alert">{friendly(asError(error))}</p>;
}

/** The accounts as column heads: avatars, each named in its tooltip. */
function Heads({ accounts }: { accounts: AccountSummary[] }) {
  return (
    <>
      {accounts.map((a) => (
        <th key={a.id} scope="col" className="cmp-head" title={accountName(a)}>
          <Avatar account={a} size={22} />
          <span className="sr-only">{accountName(a)}</span>
        </th>
      ))}
    </>
  );
}

function Groups({ accounts }: { accounts: AccountSummary[] }) {
  const ids = accounts.map((a) => a.id);
  const q = useQuery({ queryKey: ["compareGroups", ids], queryFn: () => api.accountsGroups(ids), staleTime: 5 * 60_000 });
  const rows = useMemo(() => {
    const by = new Map<number, { name: string; roles: Map<number, string> }>();
    for (const ag of q.data ?? []) for (const g of ag.groups) {
      const row = by.get(g.id) ?? { name: g.name, roles: new Map<number, string>() };
      row.roles.set(ag.accountId, g.role);
      by.set(g.id, row);
    }
    return [...by].sort((a, b) => b[1].roles.size - a[1].roles.size || a[1].name.localeCompare(b[1].name));
  }, [q.data]);
  if (q.isPending) return <Loading />;
  if (q.isError) return <Failed error={q.error} />;
  const failed = (q.data ?? []).filter((g) => g.failed).length;
  return (
    <>
      <p className="text-[13px] text-fg-2">{t("compare.groupsLead")}</p>
      {rows.length === 0 ? <p className="stats-empty">{t("compare.noGroups")}</p> : (
        <div className="cmp-scroll">
          <table className="cmp">
            <thead><tr><th scope="col" className="cmp-first">{t("compare.group")}</th><Heads accounts={accounts} /></tr></thead>
            <tbody>
              {rows.map(([id, r]) => (
                <tr key={id}>
                  <th scope="row" className="cmp-first">{r.name}<span className="meta"> · {r.roles.size}/{accounts.length}</span></th>
                  {accounts.map((a) => {
                    const role = r.roles.get(a.id);
                    return <td key={a.id} title={role ?? ""} data-on={role ? "" : undefined}>{role ? <span className="cmp-role">{role}</span> : <span className="cmp-none">·</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {failed > 0 && <p className="meta">{t("compare.someFailed", { n: failed })}</p>}
      <Funds accounts={accounts} />
    </>
  );
}

/** The Robux in groups the accounts own, read on asking (each owner's cookie). */
function Funds({ accounts }: { accounts: AccountSummary[] }) {
  const [asked, setAsked] = useState(false);
  const ids = accounts.map((a) => a.id);
  const q = useQuery({ queryKey: ["groupFunds", ids], queryFn: () => api.groupFunds(ids), enabled: asked, staleTime: 5 * 60_000, retry: false });
  const names = new Map(accounts.map((a) => [a.id, accountName(a)]));
  const total = (q.data ?? []).reduce((n, g) => n + (g.robux ?? 0), 0);
  return (
    <section className="flex flex-col gap-2 pt-2 border-t border-line">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{t("compare.funds")}</span>
        {!asked && <Button size="md" icon="database" onClick={() => setAsked(true)}>{t("compare.fundsShow")}</Button>}
      </div>
      {!asked ? <p className="text-[13px] text-fg-2">{t("compare.fundsLead")}</p>
      : q.isPending ? <Loading />
      : q.isError ? <Failed error={q.error} />
      : q.data.length === 0 ? <p className="stats-empty">{t("compare.fundsNone")}</p> : (
        <ul className="flex flex-col gap-1">
          {q.data.map((g) => (
            <li key={g.groupId} className="flex items-center gap-3 text-[13px]">
              <span className="flex-1 min-w-0 truncate">{g.name}<span className="meta"> · {names.get(g.accountId) ?? ""}</span></span>
              <span className="mono">{g.robux === null ? t("compare.fundsHidden") : `${fmtNum(g.robux)} R$`}</span>
            </li>
          ))}
          {q.data.length > 1 && (
            <li className="flex items-center gap-3 text-[13px] font-medium pt-1">
              <span className="flex-1">{t("compare.fundsTotal")}</span>
              <span className="mono">{fmtNum(total)} R$</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/** An item's ID from a catalog link or the bare number. */
export function assetOf(text: string): number | null {
  const m = /^\s*(\d{1,19})\s*$/.exec(text) ?? /roblox\.com\/(?:[a-z]{2}(?:-[a-z0-9]{2,4})?\/)?(?:catalog|library|bundles)\/(\d{1,19})/i.exec(text);
  const n = m ? Number(m[1]) : 0;
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/** Which accounts own an item (asked with each account's cookie: private inventories too). */
function Items({ accounts }: { accounts: AccountSummary[] }) {
  const [text, setText] = useState("");
  const [asset, setAsset] = useState<number | null>(null);
  const ids = accounts.map((a) => a.id);
  const q = useQuery({ queryKey: ["itemOwners", asset, ids], queryFn: () => api.itemOwners(asset!, ids), enabled: asset !== null, staleTime: 5 * 60_000, retry: false });
  const owns = new Map(q.data?.owned ?? []);
  const owners = accounts.filter((a) => owns.get(a.id));
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setAsset(assetOf(text));
        }}
      >
        <input className="field flex-1 min-w-0" spellCheck={false} placeholder={t("compare.itemInput")} aria-label={t("compare.itemInput")} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary" disabled={!assetOf(text)}>{t("compare.show")}</Button>
      </form>
      {asset === null ? <p className="text-[13px] text-fg-2">{t("compare.itemsLead")}</p>
      : q.isPending ? <Loading />
      : q.isError ? <Failed error={q.error} />
      : (
        <>
          <p className="text-[13px]">
            <span className="font-medium">{q.data.name || t("compare.itemN", { id: q.data.assetId })}</span>
            <span className="text-fg-2"> · {owners.length ? t("compare.itemOwnedBy", { n: owners.length, of: accounts.length - q.data.failed.length }) : t("compare.itemNobody")}</span>
          </p>
          <div className="cmp-scroll">
            <table className="cmp">
              <thead><tr><th scope="col" className="cmp-first">{t("compare.item")}</th><Heads accounts={accounts} /></tr></thead>
              <tbody>
                <tr>
                  <th scope="row" className="cmp-first">{q.data.name || q.data.assetId}</th>
                  {accounts.map((a) => {
                    const has = owns.get(a.id);
                    return <td key={a.id} data-on={has ? "" : undefined} title={has === undefined ? t("compare.itemUnknown") : ""}>{has ? <Icon name="check" size={13} /> : <span className="cmp-none">{has === undefined ? "?" : "·"}</span>}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
          {q.data.failed.length > 0 && <p className="meta">{t("compare.someFailed", { n: q.data.failed.length })}</p>}
        </>
      )}
    </>
  );
}

function Friends({ accounts }: { accounts: AccountSummary[] }) {
  const ids = accounts.map((a) => a.id);
  const q = useQuery({ queryKey: ["compareFriends", ids], queryFn: () => api.accountsFriendLinks(ids), staleTime: 60_000 });
  if (q.isPending) return <Loading />;
  if (q.isError) return <Failed error={q.error} />;
  const link = new Map<string, string>();
  for (const l of q.data ?? []) {
    link.set(`${l.a}:${l.b}`, l.status);
    link.set(`${l.b}:${l.a}`, l.status === "sent" ? "received" : l.status === "received" ? "sent" : l.status);
  }
  const pairs = (accounts.length * (accounts.length - 1)) / 2;
  const friends = (q.data ?? []).filter((l) => l.status === "friends").length;
  return (
    <>
      <p className="text-[13px] text-fg-2">{t("compare.friendsLead", { n: friends, of: pairs })}</p>
      <div className="cmp-scroll">
        <table className="cmp">
          <thead><tr><th scope="col" className="cmp-first" /><Heads accounts={accounts} /></tr></thead>
          <tbody>
            {accounts.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="cmp-first"><span className="inline-flex items-center gap-2"><Avatar account={row} size={18} />{accountName(row)}</span></th>
                {accounts.map((col) => {
                  if (col.id === row.id) return <td key={col.id} className="cmp-self" />;
                  const st = link.get(`${row.id}:${col.id}`);
                  const label = st === "friends" ? t("compare.isFriends") : st === "sent" ? t("compare.sent") : st === "received" ? t("compare.received") : t("compare.notFriends");
                  return (
                    <td key={col.id} title={`${accountName(row)} → ${accountName(col)}: ${label}`} data-on={st === "friends" ? "" : undefined}>
                      {st === "friends" ? <Icon name="check" size={13} /> : st ? <span className="cmp-role">{st === "sent" ? "→" : "←"}</span> : <span className="cmp-none">·</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="meta">{t("compare.friendsTip")}</p>
    </>
  );
}

function Badges({ accounts }: { accounts: AccountSummary[] }) {
  const [text, setText] = useState("");
  const [place, setPlace] = useState<number | null>(null);
  const ids = accounts.map((a) => a.id);
  const q = useQuery({ queryKey: ["compareBadges", place, ids], queryFn: () => api.accountsBadges(place!, ids), enabled: place !== null, staleTime: 5 * 60_000, retry: false });
  const owned = new Map((q.data?.owned ?? []).map(([id, have]) => [id, new Set(have)]));
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPlace(placeOf(text));
        }}
      >
        <input className="field flex-1 min-w-0" spellCheck={false} placeholder={t("compare.badgesPlace")} aria-label={t("compare.badgesPlace")} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary" disabled={!placeOf(text)}>{t("compare.show")}</Button>
      </form>
      {place === null ? <p className="text-[13px] text-fg-2">{t("compare.badgesLead")}</p>
      : q.isPending ? <Loading />
      : q.isError ? <Failed error={q.error} />
      : q.data.badges.length === 0 ? <p className="stats-empty">{t("compare.noBadges")}</p> : (
        <div className="cmp-scroll">
          <table className="cmp">
            <thead><tr><th scope="col" className="cmp-first">{t("compare.badge")}</th><Heads accounts={accounts} /></tr></thead>
            <tbody>
              {q.data.badges.map((b) => {
                const n = accounts.filter((a) => owned.get(a.id)?.has(b.id)).length;
                return (
                  <tr key={b.id}>
                    <th scope="row" className="cmp-first">{b.name}<span className="meta"> · {n}/{accounts.length}</span></th>
                    {accounts.map((a) => {
                      const has = owned.get(a.id)?.has(b.id);
                      return <td key={a.id} data-on={has ? "" : undefined}>{has ? <Icon name="check" size={13} /> : <span className="cmp-none">·</span>}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Requests({ accounts }: { accounts: AccountSummary[] }) {
  const qc = useQueryClient();
  const ids = accounts.filter((a) => a.status === "valid").map((a) => a.id);
  const key = ["friendRequests", ids];
  const q = useQuery({ queryKey: key, queryFn: () => api.friendRequests(ids), staleTime: 30_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const named = new Map(accounts.map((a) => [a.id, a]));
  async function answer(accountId: number, userId: number, accept: boolean) {
    setBusy(`${accountId}:${userId}`);
    try {
      await api.friendRequestAnswer(accountId, userId, accept);
      qc.setQueryData(key, (q.data ?? []).filter((r) => !(r.accountId === accountId && r.userId === userId)));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }
  if (q.isPending) return <Loading />;
  if (q.isError) return <Failed error={q.error} />;
  return q.data.length === 0 ? <p className="stats-empty">{t("compare.noRequests")}</p> : (
    <ul className="flex flex-col">
      {q.data.map((r) => {
        const a = named.get(r.accountId);
        const id = `${r.accountId}:${r.userId}`;
        return (
          <li key={id} className="link-row">
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="truncate"><b>{r.displayName || r.username}</b> <span className="meta">@{r.username}</span></span>
              <span className="meta truncate">{t("compare.requestTo", { account: a ? accountName(a) : "?" })}{r.sentAt ? ` · ${ago(Date.parse(r.sentAt))}` : ""}</span>
            </span>
            <Button size="sm" variant="primary" busy={busy === id} disabled={busy !== null} onClick={() => void answer(r.accountId, r.userId, true)}>{t("compare.accept")}</Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void answer(r.accountId, r.userId, false)}>{t("compare.decline")}</Button>
          </li>
        );
      })}
    </ul>
  );
}
