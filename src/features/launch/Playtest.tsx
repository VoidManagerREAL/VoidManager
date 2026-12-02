import { useState } from "react";
import { api, type AccountSummary } from "../../api";
import { useGame, useGroups, useInstances } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Switch } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Select } from "../../ui/Field";
import { json, readStored, writeStored } from "../../ui/stored";
import { toast, toastError } from "../../ui/Toast";
import { accountName, Avatar } from "../accounts/shared";
import { launchSame, useLaunchStep } from "./launchQueue";
import { LIGHT_FPS, MAX_SQUAD, parsePlaytest, pickSquad, type PlaytestPrefs } from "./playtest";
import { placeOf } from "./target";

const KEY = "voidmanager.playtest";

/** Playtest squad: N alts into your test place in one server, for multiplayer testing, and closed
 * again with one click. Who goes is picked for you (signed in, not the main, not running already). */
export function PlaytestDialog({ open, onClose, accounts }: { open: boolean; onClose: () => void; accounts: AccountSummary[] }) {
  return (
    <Dialog open={open} onClose={onClose} title={t("playtest.title")} width={520}>
      {open && <PlaytestForm accounts={accounts} onClose={onClose} />}
    </Dialog>
  );
}

function PlaytestForm({ accounts, onClose }: { accounts: AccountSummary[]; onClose: () => void }) {
  const [p, setP] = useState<PlaytestPrefs>(() => parsePlaytest(json(readStored(KEY))));
  const set = (patch: Partial<PlaytestPrefs>) => {
    const next = { ...p, ...patch };
    setP(next);
    writeStored(KEY, JSON.stringify(next));
  };
  const groups = useGroups().data ?? [];
  const instances = useInstances().data ?? [];
  const step = useLaunchStep();
  const placeId = placeOf(p.place);
  const game = useGame(placeId).data;
  const running = new Set(instances.map((i) => i.accountId));
  const groupId = p.groupId !== null && groups.some((g) => g.id === p.groupId) ? p.groupId : null;
  const squad = pickSquad(accounts, running, groupId, p.count);
  const live = instances.filter((i) => p.squad.includes(i.accountId));
  const [closing, setClosing] = useState(false);

  function go() {
    if (!placeId || !squad.length) return;
    set({ squad: squad.map((a) => a.id) });
    void launchSame(squad, { kind: "place", placeId, launchData: null }, { sameServer: "pickFirst", fpsCap: p.light ? LIGHT_FPS : null });
    onClose();
  }
  async function closeSquad() {
    setClosing(true);
    const done = await Promise.allSettled(live.map((i) => api.instanceClose(i.id, false)));
    setClosing(false);
    const failed = done.find((r) => r.status === "rejected");
    if (failed) toastError((failed as PromiseRejectedResult).reason);
    else toast(t("playtest.closed"));
  }

  return (
    <form
      className="dlg-body flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <p className="text-fg-2 text-[13px]">{t("playtest.intro")}</p>
      <div className="flex flex-col gap-1.5">
        <label className="label text-fg" htmlFor="playtest-place">{t("playtest.place")}</label>
        <input
          id="playtest-place"
          className="field"
          inputMode="url"
          spellCheck={false}
          placeholder={t("playtest.placePlaceholder")}
          value={p.place}
          data-autofocus
          aria-invalid={(p.place.trim() !== "" && !placeId) || undefined}
          onChange={(e) => set({ place: e.target.value })}
        />
        <span className="text-[12px] text-fg-3 min-h-[1.2em]" aria-live="polite">
          {p.place.trim() === "" ? t("playtest.placeHint") : !placeId ? t("playtest.placeBad") : game?.name ?? t("playtest.placeId", { id: placeId })}
        </span>
      </div>
      <div className="flex gap-3 flex-wrap">
        <label className="flex flex-col gap-1.5 flex-1 min-w-[140px]">
          <span className="label text-fg">{t("playtest.from")}</span>
          <Select
            value={groupId === null ? "" : String(groupId)}
            onChange={(v) => set({ groupId: v === "" ? null : Number(v) })}
            options={[{ value: "", label: t("playtest.anyAlt") }, ...groups.map((g) => ({ value: String(g.id), label: g.name }))]}
          />
        </label>
        <label className="flex flex-col gap-1.5 w-32">
          <span className="label text-fg">{t("playtest.count")}</span>
          <input
            className="field tabular-nums"
            type="number"
            min={1}
            max={MAX_SQUAD}
            value={p.count}
            onChange={(e) => set({ count: Math.min(MAX_SQUAD, Math.max(1, Math.round(Number(e.target.value) || 1))) })}
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="label text-fg" aria-hidden="true">{t("playtest.light", { fps: LIGHT_FPS })}</span>
        <Switch label={t("playtest.light", { fps: LIGHT_FPS })} checked={p.light} onChange={(light) => set({ light })} />
      </div>
      <div className="well px-3 py-2.5 flex flex-col gap-2" role="status">
        {squad.length ? (
          <>
            <span className="flex flex-wrap gap-1.5">
              {squad.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5 text-[13px] pe-2">
                  <Avatar account={a} size={20} />
                  <span className="max-w-[120px] truncate">{accountName(a)}</span>
                </span>
              ))}
            </span>
            {squad.length < p.count && <span className="text-[12px] text-attention">{t("playtest.short", { n: squad.length, want: p.count })}</span>}
          </>
        ) : (
          <span className="text-[13px] text-attention">{t("playtest.none")}</span>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {live.length > 0 && (
          <Button icon="x" busy={closing} onClick={() => void closeSquad()}>{t("playtest.close", { n: live.length })}</Button>
        )}
        <Button variant="ghost" className="ms-auto" onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="primary" type="submit" icon="play" disabled={!placeId || !squad.length || step !== null}>
          {t("playtest.go", { n: squad.length })}
        </Button>
      </div>
    </form>
  );
}
