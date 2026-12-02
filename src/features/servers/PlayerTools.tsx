// The server browser's own tools: saved servers (bookmarks with a note), a player blocklist that
// marks the servers those players are in, and Most friends. Both lists are kept encrypted in
// VoidManager's database (`ui_store`): a server's id and the players you avoid are nobody else's business.
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, asError } from "../../api";
import { fmtDate, t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { Popover, useAnchor } from "../../ui/Popover";
import { friendly, toast } from "../../ui/Toast";
import { useUiStore } from "../../ui/uiStore";
import { MAX_BLOCKED, MAX_BOOKMARKS, parseBlocked, parseBookmarks, type Bookmark } from "./serverLists";

export { bestFit, mostFriends, type Bookmark } from "./serverLists";
import { short } from "./ServerTables";

export const useBookmarks = () => useUiStore("serverBookmarks", parseBookmarks);
export const useBlocklist = () => useUiStore("playerBlocklist", parseBlocked);

/** The servers of this place a blocked player is in, as the asking account sees them: job id to
 * their names. Looked at again every minute while the browser is open. */
export function useBlockedServers(place: number | null, asker: number | undefined) {
  const list = useBlocklist().value ?? [];
  const ids = list.map((b) => b.userId);
  const q = useQuery({
    queryKey: ["blockedServers", place, asker, ids],
    queryFn: () => api.usersPresence(asker!, ids),
    enabled: place !== null && asker !== undefined && ids.length > 0,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const names = new Map(list.map((b) => [b.userId, b.name]));
  const out = new Map<string, string[]>();
  for (const w of q.data ?? []) {
    const job = w.presence.gameId;
    if (!job || (w.presence.placeId !== place && w.presence.rootPlaceId !== place)) continue;
    out.set(job, [...(out.get(job) ?? []), names.get(w.userId) ?? String(w.userId)]);
  }
  return out;
}

/** Saved servers: pick one (its game loads and the server is picked), or save the picked one. */
export function SavedServers({ place, game, picked, onOpen }: {
  place: number | null;
  game: string;
  /** The public server picked now, if any. */
  picked: string | null;
  onOpen: (b: Bookmark) => void;
}) {
  const id = `${useId()}saved`;
  const anchor = useAnchor();
  const store = useBookmarks();
  const list = store.value ?? [];
  const [note, setNote] = useState("");
  const saved = picked ? list.some((b) => b.jobId === picked) : false;
  const save = () => {
    if (!picked || place === null) return;
    const b: Bookmark = { placeId: place, jobId: picked, game, note: note.trim(), at: Date.now() };
    void store.save([b, ...list.filter((x) => x.jobId !== picked)].slice(0, MAX_BOOKMARKS)).then(() => toast(t("servers.saved.done")), (e) => toast(friendly(asError(e))));
    setNote("");
  };
  return (
    <>
      <button type="button" className="btn btn-sm" popoverTarget={id} style={anchor.style} aria-haspopup="dialog">
        <Icon name="star" size={14} />
        {t("servers.saved.button")}
        <Icon name="chevron" size={12} />
      </button>
      <Popover id={id} anchor={anchor.name} role="dialog" label={t("servers.saved.button")}>
        <div className="flex flex-col gap-1 p-1.5 w-[340px] max-w-[90vw]">
          {store.error ? (
            <p className="meta px-1.5 py-1">{t("scratch.locked")}</p>
          ) : list.length === 0 ? (
            <p className="meta px-1.5 py-1">{t("servers.saved.none")}</p>
          ) : (
            list.map((b) => (
              <div key={b.jobId} className="flex items-center gap-1">
                <button
                  type="button"
                  className="menu-item flex-1 min-w-0 flex-col items-start gap-0"
                  onClick={() => {
                    onOpen(b);
                    document.getElementById(id)?.hidePopover();
                  }}
                >
                  <span className="truncate max-w-full">{b.note || b.game || String(b.placeId)}</span>
                  <span className="meta truncate max-w-full">
                    {b.note && b.game ? `${b.game} · ` : ""}
                    <span className="mono">{short(b.jobId)}</span>
                    {b.at > 0 && ` · ${fmtDate(b.at, { dateStyle: "medium" })}`}
                  </span>
                </button>
                <IconButton icon="x" size="sm" label={t("servers.saved.remove", { name: b.note || short(b.jobId) })} onClick={() => void store.save(list.filter((x) => x.jobId !== b.jobId))} />
              </div>
            ))
          )}
          <form
            className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-line"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="flex items-center gap-1.5">
              <Input aria-label={t("servers.saved.note")} placeholder={t("servers.saved.note")} value={note} maxLength={80} className="flex-1 min-w-0" disabled={!picked} onChange={(e) => setNote(e.target.value)} />
              <Button size="sm" type="submit" disabled={!picked || !!store.error}>{saved ? t("servers.saved.update") : t("servers.saved.save")}</Button>
            </div>
            <p className="meta px-0.5">{picked ? t("servers.saved.hint") : t("servers.saved.pickFirst")}</p>
          </form>
        </div>
      </Popover>
    </>
  );
}

/** Players to avoid: the servers they're in are marked and can't be picked. */
export function Blocklist({ asker }: { asker: number | undefined }) {
  const id = `${useId()}block`;
  const anchor = useAnchor();
  const store = useBlocklist();
  const list = store.value ?? [];
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    const n = name.trim();
    if (!n || busy) return;
    if (list.length >= MAX_BLOCKED) return setError(t("servers.block.full", { n: MAX_BLOCKED }));
    setBusy(true);
    setError(null);
    try {
      const u = await api.userLookup(n);
      if (!list.some((b) => b.userId === u.userId)) await store.save([...list, { userId: u.userId, name: u.username }]);
      setName("");
    } catch (e) {
      setError(friendly(asError(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="btn btn-sm" popoverTarget={id} style={anchor.style} aria-haspopup="dialog">
        <Icon name="shield" size={14} />
        {list.length ? t("servers.block.buttonN", { n: list.length }) : t("servers.block.button")}
        <Icon name="chevron" size={12} />
      </button>
      <Popover id={id} anchor={anchor.name} role="dialog" label={t("servers.block.button")}>
        <div className="flex flex-col gap-1 p-1.5 w-[300px] max-w-[90vw]">
          {store.error ? (
            <p className="meta px-1.5 py-1">{t("scratch.locked")}</p>
          ) : list.length === 0 ? (
            <p className="meta px-1.5 py-1">{t("servers.block.none")}</p>
          ) : (
            list.map((b) => (
              <div key={b.userId} className="flex items-center gap-1 ps-1.5">
                <span className="flex-1 min-w-0 truncate text-[13px]">{b.name}</span>
                <IconButton icon="x" size="sm" label={t("servers.block.remove", { name: b.name })} onClick={() => void store.save(list.filter((x) => x.userId !== b.userId))} />
              </div>
            ))
          )}
          <form
            className="flex flex-col gap-1.5 pt-1.5 mt-0.5 border-t border-line"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <div className="flex items-center gap-1.5">
              <Input aria-label={t("servers.block.name")} placeholder={t("servers.block.name")} value={name} maxLength={40} className="flex-1 min-w-0" onChange={(e) => (setName(e.target.value), setError(null))} />
              <Button size="sm" type="submit" busy={busy} disabled={!name.trim() || !!store.error}>{t("servers.block.add")}</Button>
            </div>
            {error && <p role="alert" className="alert text-[13px]">{error}</p>}
            <p className="meta px-0.5">{asker === undefined ? t("servers.block.needAccount") : t("servers.block.hint")}</p>
          </form>
        </div>
      </Popover>
    </>
  );
}
