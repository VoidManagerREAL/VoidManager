import "./live.css";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { keyName } from "../macros/steps";
import { MultiboxCard } from "./MultiboxCard";
import { SetupPacks } from "../packs/SetupPacks";
import { left, readTimers, writeTimers, type Timer } from "./timers";
import { meaningOf } from "../watcher/WatcherPanel";
import { WatcherPanel } from "../watcher/WatcherPanel";
import { api, type AccountSummary, type Instance } from "../../api";
import { useAccounts, useInstances, useSettings } from "../../data";
import { t } from "../../i18n";
import { requestNavigation } from "../../app/navigation";
import { Button, IconButton } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Segmented } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import { Popover, useAnchor } from "../../ui/Popover";
import { toast, toastError } from "../../ui/Toast";
import { clientName } from "../dashboard/ClientCard";
import { accountName } from "../accounts/shared";
import { useThumbnail } from "../dashboard/useThumbnail";
import type { PreviewFps } from "../dashboard/previewFps";
import { readStored, writeStored } from "../../ui/stored";

const RATES = [5, 15, 30] as const satisfies readonly PreviewFps[];
type Rate = (typeof RATES)[number];
const RATE_KEY = "voidmanager.liveFps";
const SIZE_KEY = "voidmanager.liveSize";
const SIZES = ["s", "m", "l"] as const;
type Size = (typeof SIZES)[number];

/** Live: every running client side by side, moving. Click one to play it; with the Main layout,
 * send one to the big spot. */
export function LiveView() {
  const instances = (useInstances().data ?? []).filter((i) => i.state !== "exited");
  const accounts = useAccounts().data ?? [];
  const layout = useSettings().data?.windowLayout ?? "off";
  const [rate, setRateState] = useState<Rate>(() => RATES.find((r) => String(r) === readStored(RATE_KEY)) ?? 15);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [size, setSizeState] = useState<Size>(() => SIZES.find((s) => s === readStored(SIZE_KEY)) ?? "m");
  const [spot, setSpot] = useState<string | null>(null);
  // Timers over clients: one countdown per account; a second's tick only while one runs.
  const [timers, setTimersState] = useState(readTimers);
  const [now, setNow] = useState(Date.now());
  const setTimers = (t: Record<number, Timer>) => {
    writeTimers(t);
    setTimersState(t);
  };
  const anyTimer = Object.keys(timers).length > 0;
  useEffect(() => {
    if (!anyTimer) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [anyTimer]);
  useEffect(() => {
    const done = Object.entries(timers).filter(([, t]) => t.endsAt <= now);
    if (!done.length) return;
    const next = { ...timers };
    for (const [id, tm] of done) {
      const a = accounts.find((x) => x.id === Number(id));
      const who = a ? accountName(a) : "?";
      toast(t("live.timerDone", { label: tm.label || t("live.timer"), name: who }), "ok", true);
      delete next[Number(id)];
    }
    setTimers(next);
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  // Spotlight: one client in front, the others out of the way; ending it puts the tiles back.
  const spotlight = async (id: string) => {
    for (const o of instances) if (o.id !== id) await api.instanceShow(o.id, "minimize").catch(() => {});
    await api.instanceShow(id, "focus").catch(toastError);
    setSpot(id);
  };
  const unspot = async () => {
    for (const o of instances) if (o.id !== spot) await api.instanceShow(o.id, "restore").catch(() => {});
    setSpot(null);
    if (layout !== "off") await api.instancesTile(false).catch(() => {});
  };
  const setRate = (r: Rate) => {
    writeStored(RATE_KEY, String(r));
    setRateState(r);
  };
  const setSize = (s: Size) => {
    writeStored(SIZE_KEY, s);
    setSizeState(s);
  };
  return (
    <main className="scroll flex-1 min-w-0 page live-page">
      <header className="live-head">
        <div className="flex flex-col gap-1 min-w-0">
          <h1 className="page-title">{t("app.nav.live")}</h1>
          <p className="page-sub">{t("live.sub")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label={t("live.size")} value={size} options={SIZES.map((s) => ({ value: s, label: t(`live.size.${s}`) }))} onChange={setSize} />
          <Segmented label={t("live.rate")} value={rate} options={RATES.map((r) => ({ value: r, label: t("dashboard.fps", { fps: r }) }))} onChange={setRate} />
          {instances.length > 0 && (
            <Button size="md" icon="camera" onClick={() => void api.instancesScreenshot([]).then((n) => n > 0 && toast(t("live.snapped", { count: n, n })), toastError)}>
              {t("live.snapAll")}
            </Button>
          )}
          {spot && (
            <Button size="md" icon="grid" onClick={() => void unspot()}>
              {t("live.spotlightEnd")}
            </Button>
          )}
          <SetupPacks />
          <Button size="md" icon="layoutSide" onClick={() => void api.overlayToggle().catch(toastError)}>
            {t("live.overlay")}
          </Button>
        </div>
      </header>
      <div className="live-cards">
        <MultiboxCard count={instances.length} />
        <WatcherPanel />
      </div>
      {instances.length > 0 && <Broadcast accounts={instances.map((i) => i.accountId).filter((a) => picked.has(a))} picked={picked.size} />}
      {instances.length === 0 ? (
        <section className="panel live-empty">
          <Icon name="live" size={30} />
          <p className="font-medium">{t("live.none")}</p>
          <p className="text-[13px] text-fg-2 max-w-[46ch]">{t("live.noneHint")}</p>
          <Button variant="primary" size="md" icon="play" onClick={() => requestNavigation("launch")}>
            {t("live.play")}
          </Button>
        </section>
      ) : (
        <ul className="live-grid" data-size={size}>
          {instances.map((i, n) => (
            <LiveTile
              key={i.id}
              inst={i}
              n={n + 1}
              account={accounts.find((a) => a.id === i.accountId)}
              rate={rate}
              main={layout === "main"}
              onSpot={() => void spotlight(i.id)}
              timer={timers[i.accountId] ? left(timers[i.accountId]!.endsAt - now) : null}
              onTimer={(tm) => {
                const next = { ...timers };
                if (tm) next[i.accountId] = tm;
                else delete next[i.accountId];
                setTimers(next);
              }}
              picked={picked.has(i.accountId)}
              onPick={(on) =>
                setPicked((p) => {
                  const next = new Set(p);
                  if (on) next.add(i.accountId);
                  else next.delete(i.accountId);
                  return next;
                })
              }
            />
          ))}
        </ul>
      )}
      {instances.length > 0 && layout !== "off" && <p className="meta live-keys">{t("live.keys")}</p>}
    </main>
  );
}

/** Broadcast: one chat message or one key press, sent to each picked client (all when none is picked) in turn. */
function Broadcast({ accounts, picked }: { accounts: number[]; picked: number }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const send = (t: string | null, key: string | null) => api.broadcast(accounts, t, key).catch(toastError);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!listening) return;
    e.preventDefault();
    const k = keyName(e.code);
    if (k) {
      setListening(false);
      void send(null, k);
    }
  };
  return (
    <section className="panel live-cast">
      <Icon name="send" size={16} />
      <span className="live-cast-to">{picked ? t("live.castPicked", { count: picked, n: picked }) : t("live.castAll")}</span>
      <form
        className="flex flex-1 min-w-[14rem] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void send(text, null).then(() => setText(""));
        }}
      >
        <Input value={text} maxLength={200} placeholder={t("live.castChat")} aria-label={t("live.castChat")} onChange={(e) => setText(e.target.value)} className="flex-1" />
        <Button type="submit" size="md" disabled={!text.trim()}>{t("live.castSend")}</Button>
      </form>
      <button type="button" className="btn btn-md" data-listening={listening || undefined} onClick={() => setListening(true)} onBlur={() => setListening(false)} onKeyDown={onKey}>
        {listening ? t("live.castPress") : t("live.castKey")}
      </button>
    </section>
  );
}

function LiveTile({ inst: i, n, account, rate, main, picked, onPick, onSpot, timer, onTimer }: {
  inst: Instance;
  n: number;
  account: AccountSummary | undefined;
  rate: Rate;
  main: boolean;
  picked: boolean;
  onPick: (on: boolean) => void;
  onSpot: () => void;
  timer: string | null;
  onTimer: (t: Timer | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const covered = useRef(false);
  const { status, painted } = useThumbnail(i.id, canvas, rate, covered);
  const name = clientName(i, account);
  const note = status === "minimized" ? t("dashboard.minimized") : status === "noWindow" ? t("dashboard.noWindow") : status === "pending" || !painted ? t("dashboard.waitingPicture") : null;
  const play = () => void api.instanceShow(i.id, "focus").catch(toastError);
  return (
    <li className="live-tile" data-live={i.state} data-hidden={status === "minimized" || undefined} data-picked={picked || undefined} data-alert={i.state === "disconnected" || undefined}>
      <button type="button" className="live-pic" onClick={play} aria-label={t("live.playName", { name })}>
        <canvas ref={canvas} />
        {i.state === "disconnected" ? <span className="live-note live-note-alert">{i.note ? meaningOf({ kind: "disconnect", reason: i.note }) : t("live.disconnected")}</span> : note && <span className="live-note">{note}</span>}
        <span className="live-n" aria-hidden="true">{n}</span>
        {timer && <span className="live-timer">{timer}</span>}
      </button>
      <div className="live-foot">
        <span className="live-led" aria-hidden="true" />
        <span className="live-name truncate">{name}</span>
        <span className="flex items-center ms-auto">
          <IconButton icon={picked ? "check" : "send"} size="sm" aria-pressed={picked} label={t("live.castPick", { name })} onClick={() => onPick(!picked)} />
          <VolumeButton id={i.id} name={name} />
          <TimerButton id={i.id} name={name} on={!!timer} onTimer={onTimer} />
          <IconButton icon="target" size="sm" label={t("live.spotlight", { name })} onClick={onSpot} />
          <IconButton icon="camera" size="sm" label={t("live.snap", { name })} onClick={() => void api.instancesScreenshot([i.id]).catch(toastError)} />
          <IconButton icon="external" size="sm" label={t("live.pip", { name })} onClick={() => void api.pipOpen(i.id).catch(toastError)} />
          {main && <IconButton icon="expand" size="sm" label={t("live.makeMain", { name })} onClick={() => void api.instanceToMain(i.id).catch(toastError)} />}
          <IconButton icon="minimize" size="sm" label={t("live.minimize", { name })} onClick={() => void api.instanceShow(i.id, status === "minimized" ? "restore" : "minimize").catch(toastError)} />
        </span>
      </div>
    </li>
  );
}

/** The client's own volume: a slider in a popover (the per-client mixer). */
function VolumeButton({ id, name }: { id: string; name: string }) {
  const [vol, setVol] = useState<number | null>(null);
  const anchor = useAnchor();
  const pop = `vol-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <IconButton icon="volume" size="sm" popoverTarget={pop} style={anchor.style} label={t("live.volume", { name })} />
      <Popover id={pop} anchor={anchor.name} placement="above-center" role="dialog" label={t("live.volume", { name })} onToggle={(o) => o && void api.instanceVolume(id).then((v) => setVol(v ? v[0] : null), () => setVol(null))}>
        <div className="live-vol">
          {vol === null ? (
            <span className="text-[12px] text-fg-3">{t("live.volumeNone")}</span>
          ) : (
            <>
              <input
                type="range"
                min={0}
                max={100}
                value={vol}
                aria-label={t("live.volume", { name })}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVol(v);
                  void api.instanceSetVolume(id, v).catch(() => {});
                }}
              />
              <span className="tabular-nums text-[12px] w-8 text-end">{vol}</span>
            </>
          )}
        </div>
      </Popover>
    </>
  );
}

/** A countdown over the client: minutes and an optional label; ends with a lasting toast. */
function TimerButton({ id, name, on, onTimer }: { id: string; name: string; on: boolean; onTimer: (t: Timer | null) => void }) {
  const anchor = useAnchor();
  const pop = `tmr-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [min, setMin] = useState(5);
  const [label, setLabel] = useState("");
  const close = () => document.getElementById(pop)?.hidePopover();
  return (
    <>
      <IconButton icon="clock" size="sm" popoverTarget={pop} style={anchor.style} label={t("live.timerFor", { name })} aria-pressed={on} />
      <Popover id={pop} anchor={anchor.name} placement="above-center" role="dialog" label={t("live.timerFor", { name })}>
        <form
          className="live-timer-form"
          onSubmit={(e) => {
            e.preventDefault();
            onTimer({ endsAt: Date.now() + min * 60_000, label: label.trim() });
            close();
          }}
        >
          <Input value={label} maxLength={30} placeholder={t("live.timerLabel")} aria-label={t("live.timerLabel")} onChange={(e) => setLabel(e.target.value)} />
          <div className="flex items-center gap-2">
            <Input type="number" min={1} max={720} value={min} aria-label={t("live.timerMinutes")} className="w-20" onChange={(e) => setMin(Math.max(1, Math.min(720, Math.round(Number(e.target.value) || 1))))} />
            <span className="text-[12px] text-fg-2 flex-1">{t("live.timerMinutes")}</span>
            {on && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onTimer(null);
                  close();
                }}
              >
                {t("live.timerStop")}
              </Button>
            )}
            <Button size="sm" variant="primary" type="submit">{t("live.timerStart")}</Button>
          </div>
        </form>
      </Popover>
    </>
  );
}
