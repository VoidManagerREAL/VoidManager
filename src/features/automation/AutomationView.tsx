import "./automation.css";
import { useId, useState } from "react";
import { save as saveFile } from "@tauri-apps/plugin-dialog";
import { api, type AccountSummary, type Favourite, type Follow, type Schedule, type ScheduleAction, type UpdateWatch } from "../../api";
import { useAccounts, useFavourites, useSetSettings, useSettings } from "../../data";
import { t, type Key } from "../../i18n";
import { Chip } from "../../ui/Bits";
import { Button, IconButton } from "../../ui/Button";
import { Switch } from "../../ui/controls";
import { Checkbox, Input, Select } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";
import { accountName, ago, Avatar } from "../accounts/shared";
import { Rules } from "./Rules";
import { EVERY_DAY, hhmm, minuteOf, weekdays } from "./time";

/** A fresh id for a row (the backend only checks they differ). */
const newId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 36);

type ActionKind = ScheduleAction["kind"];
const ACTIONS: Record<ActionKind, Key> = {
  launchFavourite: "automation.action.launchFavourite",
  closeAll: "automation.action.closeAll",
  killAll: "automation.action.killAll",
  serverHop: "automation.action.serverHop",
  report: "automation.action.report",
  closeFavourite: "automation.action.closeFavourite",
  gameStats: "automation.action.gameStats",
};
const REPEATS = [0, 15, 30, 60, 120, 240, 360];
const IDLES = [0, 5, 15, 30, 60];
/** Automation: schedules (an action at a time of day) and follows (accounts sent after a Roblox user
 * whenever they join a game). Both are kept in the settings and run by the backend (`automation.rs`),
 * in the tray too. */
export function AutomationView() {
  const settings = useSettings().data;
  const set = useSetSettings();
  const favourites = useFavourites().data ?? [];
  const accounts = useAccounts().data ?? [];
  if (!settings) return <main className="scroll flex-1 min-w-0 page" />;
  const saveSchedules = (schedules: Schedule[]) => set.mutate({ schedules });
  const saveFollows = (follows: Follow[]) => set.mutate({ follows });

  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="auto-page">
        <header className="auto-head">
          <h1 className="page-title">{t("app.nav.automation")}</h1>
          <p className="page-sub">{t("automation.lead")}</p>
        </header>
        <Schedules list={settings.schedules} favourites={favourites} onChange={saveSchedules} />
        <Follows list={settings.follows} accounts={accounts} onChange={saveFollows} />
        <Rules list={settings.rules} favourites={favourites} onChange={(rules) => set.mutate({ rules })} />
        <section className="panel auto-section" aria-labelledby="auto-updates">
          <div className="auto-bar">
            <span className="auto-icon" aria-hidden="true"><Icon name="refresh" size={16} /></span>
            <div className="flex-1 min-w-0">
              <h2 id="auto-updates" className="section-title">{t("automation.updates")}</h2>
              <p className="text-[13px] text-fg-2">{t("automation.updatesHint")}</p>
            </div>
            <Select<UpdateWatch>
              aria-label={t("automation.updates")}
              value={settings.updateWatch}
              onChange={(updateWatch) => set.mutate({ updateWatch })}
              options={[
                { value: "off", label: t("automation.updatesOff") },
                { value: "notify", label: t("automation.updatesNotify") },
                { value: "hop", label: t("automation.updatesHop") },
              ]}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

function Schedules({ list, favourites, onChange }: { list: Schedule[]; favourites: Favourite[]; onChange: (l: Schedule[]) => void }) {
  const add = () => {
    // The next whole hour, every day: a starting point most edits only nudge.
    const next = (new Date().getHours() + 1) % 24;
    const action: ScheduleAction = favourites.length ? { kind: "launchFavourite", favouriteId: favourites[0].id } : { kind: "closeAll" };
    onChange([...list, { id: newId(), enabled: true, action, atMin: next * 60, days: EVERY_DAY, lastRun: null, everyMin: 0, skipNext: false, idleMin: 0, onPower: false }]);
  };
  const update = (id: string, patch: Partial<Schedule>) => onChange(list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  return (
    <section className="panel auto-section" aria-labelledby="auto-schedules">
      <div className="auto-bar">
        <span className="auto-icon" aria-hidden="true"><Icon name="clock" size={16} /></span>
        <div className="flex-1 min-w-0">
          <h2 id="auto-schedules" className="section-title">{t("automation.schedules")}</h2>
          <p className="text-[13px] text-fg-2">{t("automation.schedulesHint")}</p>
        </div>
        {list.length > 0 && (
          <Button size="md" variant="ghost" icon="download" onClick={() => void exportIcs(list, favourites)} data-tip={t("automation.exportIcsHint")}>
            {t("automation.exportIcs")}
          </Button>
        )}
        <Button size="md" icon="plus" onClick={add} disabled={list.length >= 50}>{t("automation.addSchedule")}</Button>
      </div>
      {list.length > 0 && <Week list={list} favourites={favourites} />}
      {list.length === 0 ? (
        <p className="auto-empty">{t("automation.noSchedules")}</p>
      ) : (
        <ul className="auto-list">
          {list.map((s) => (
            <ScheduleRow key={s.id} s={s} favourites={favourites} onChange={(p) => update(s.id, p)} onRemove={() => onChange(list.filter((x) => x.id !== s.id))} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** What a schedule does, in words (the calendar's and the calendar file's). */
function describe(s: Schedule, favourites: Favourite[]) {
  const a = s.action;
  if (a.kind === "gameStats") return `${t(ACTIONS.gameStats)} · ${a.placeId}`;
  if (a.kind !== "launchFavourite" && a.kind !== "closeFavourite") return t(ACTIONS[a.kind]);
  const f = favourites.find((x) => x.id === a.favouriteId);
  if (!f) return t(ACTIONS[a.kind]);
  return a.kind === "launchFavourite" ? t("automation.launchName", { name: f.name }) : t("automation.closeName", { name: f.name });
}

/** The favourite an action names, if it names one. */
const favOf = (a: ScheduleAction) => (a.kind === "launchFavourite" || a.kind === "closeFavourite" ? a.favouriteId : null);

/** The week at a glance: each day's schedules by time, today marked. */
function Week({ list, favourites }: { list: Schedule[]; favourites: Favourite[] }) {
  const days = weekdays();
  const today = new Date().getDay();
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  // A once-only schedule shows on the day it will run: today if its time is still ahead, else tomorrow.
  const runsOn = (s: Schedule, day: number) =>
    s.days === 0 ? (s.everyMin > 0 ? true : day === (s.atMin > now ? today : (today + 1) % 7)) : (s.days & (1 << day)) !== 0;
  return (
    <div className="auto-week" role="table" aria-label={t("automation.week")}>
      {days.map((d, day) => {
        const items = list.filter((s) => s.enabled && runsOn(s, day)).sort((a, b) => a.atMin - b.atMin);
        return (
          <div key={d.bit} role="row" className={`auto-day ${day === today ? "auto-today" : ""}`}>
            <div role="columnheader" className="auto-day-name" aria-label={d.long}>{d.short}</div>
            {items.map((s) => (
              <div key={s.id} role="cell" className={`auto-event auto-event-${s.action.kind}`} title={describe(s, favourites)}>
                <span className="mono">{hhmm(s.atMin)}</span>
                {s.everyMin > 0 && <span className="auto-every">↻{s.everyMin}′</span>}
                <span className="truncate">{describe(s, favourites)}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

const ICS_DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
/** The schedules as an iCalendar file (Google, Outlook, Apple), in local time, repeating as they do. */
export function icsOf(list: Schedule[], name: (s: Schedule) => string, today = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const esc = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//VoidManager//Automation//EN", "CALSCALE:GREGORIAN"];
  for (const s of list.filter((x) => x.enabled)) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), Math.floor(s.atMin / 60), s.atMin % 60);
    // Its first run from today on.
    for (let i = 0; i < 8 && (start < today || (s.days !== 0 && !(s.days & (1 << start.getDay())))); i++) start.setDate(start.getDate() + 1);
    const end = new Date(start.getTime() + 15 * 60_000);
    const repeat = s.days === 0 ? (s.everyMin > 0 ? "RRULE:FREQ=DAILY" : null) : `RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAYS.filter((_, i) => s.days & (1 << i)).join(",")}`;
    const title = s.everyMin > 0 ? `${name(s)} (${t("automation.repeatEvery", { min: s.everyMin })})` : name(s);
    lines.push("BEGIN:VEVENT", `UID:${s.id}@voidmanager`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(`VoidManager: ${title}`)}`);
    if (repeat) lines.push(repeat);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

async function exportIcs(list: Schedule[], favourites: Favourite[]) {
  try {
    const path = await saveFile({ defaultPath: "VoidManager-schedules.ics", filters: [{ name: "iCalendar", extensions: ["ics"] }] });
    if (!path) return;
    await api.icsExport(path, icsOf(list, (s) => describe(s, favourites)));
    toast(t("common.exported"));
  } catch (e) {
    toastError(e);
  }
}

function ScheduleRow({ s, favourites, onChange, onRemove }: { s: Schedule; favourites: Favourite[]; onChange: (p: Partial<Schedule>) => void; onRemove: () => void }) {
  const id = useId();
  const days = weekdays();
  const [time, setTime] = useState(hhmm(s.atMin));
  const [place, setPlace] = useState(s.action.kind === "gameStats" ? String(s.action.placeId) : "");
  const setKind = (kind: ActionKind) => {
    const favouriteId = favOf(s.action) ?? favourites[0]?.id ?? 0;
    const action: ScheduleAction =
      kind === "launchFavourite" || kind === "closeFavourite" ? { kind, favouriteId } : kind === "gameStats" ? { kind, placeId: Number(place) || 0 } : { kind };
    onChange({ action });
  };
  const fav = favOf(s.action);
  const missing = fav !== null && !favourites.some((f) => f.id === fav);
  return (
    <li className={`auto-row ${s.enabled ? "" : "auto-off"}`}>
      <div className="auto-row-main">
        <Switch label={t("automation.scheduleOn")} checked={s.enabled} onChange={(enabled) => onChange({ enabled })} />
        <label className="auto-field">
          <span className="auto-label">{t("automation.time")}</span>
          <Input
            type="time"
            className="auto-time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            onBlur={() => {
              const m = minuteOf(time);
              if (m === null) setTime(hhmm(s.atMin));
              else if (m !== s.atMin) onChange({ atMin: m });
            }}
          />
        </label>
        <label className="auto-field">
          <span className="auto-label">{t("automation.repeat")}</span>
          <Select<string>
            value={String(s.everyMin)}
            onChange={(v) => onChange({ everyMin: Number(v) })}
            options={REPEATS.map((m) => ({ value: String(m), label: m === 0 ? t("automation.repeatOff") : t("automation.repeatEvery", { min: m }) }))}
          />
        </label>
        <label className="auto-field">
          <span className="auto-label">{t("automation.action")}</span>
          <Select<ActionKind>
            value={s.action.kind}
            onChange={setKind}
            options={(Object.keys(ACTIONS) as ActionKind[]).map((k) => ({ value: k, label: t(ACTIONS[k]) }))}
          />
        </label>
        {s.action.kind === "gameStats" && (
          <label className="auto-field">
            <span className="auto-label">{t("automation.placeId")}</span>
            <Input
              mono
              className="w-[150px]"
              inputMode="numeric"
              placeholder="123456789"
              value={place}
              onChange={(e) => setPlace(e.target.value.replace(/\D/g, "").slice(0, 16))}
              onBlur={() => Number(place) > 0 && onChange({ action: { kind: "gameStats", placeId: Number(place) } })}
            />
          </label>
        )}
        {fav !== null && (
          <label className="auto-field">
            <span className="auto-label">{t("automation.favourite")}</span>
            {favourites.length ? (
              <Select<string>
                value={missing ? "" : String(fav)}
                onChange={(v) => onChange({ action: { kind: s.action.kind === "closeFavourite" ? "closeFavourite" : "launchFavourite", favouriteId: Number(v) } })}
                options={[...(missing ? [{ value: "", label: "—" }] : []), ...favourites.map((f) => ({ value: String(f.id), label: f.name }))]}
              />
            ) : (
              <span className="text-[13px] text-attention">{t("automation.noFavourites")}</span>
            )}
          </label>
        )}
        <span className="ms-auto flex items-center gap-1">
          {s.enabled && (
            <Chip small pressed={s.skipNext} onClick={() => onChange({ skipNext: !s.skipNext })} data-tip={t("automation.skipNextHint")}>
              {t("automation.skipNext")}
            </Chip>
          )}
          <IconButton icon="trash" size="sm" label={t("automation.remove")} onClick={onRemove} />
        </span>
      </div>
      <div className="auto-row-sub" role="group" aria-labelledby={`${id}-days`}>
        <span id={`${id}-days`} className="auto-label">{t("automation.days")}</span>
        {s.everyMin === 0 && <Chip small pressed={s.days === 0} onClick={() => onChange({ days: s.days === 0 ? EVERY_DAY : 0 })}>{t("automation.once")}</Chip>}
        <Chip small pressed={s.days === EVERY_DAY} onClick={() => onChange({ days: EVERY_DAY })}>{t("automation.everyDay")}</Chip>
        <span className="auto-sep" aria-hidden="true" />
        {days.map((d) => (
          <Chip
            key={d.bit}
            small
            pressed={s.days !== 0 && (s.days & d.bit) !== 0}
            aria-label={d.long}
            // The last day off makes it a once-only schedule: say so with the Once chip.
            onClick={() => onChange({ days: s.days === 0 ? d.bit : s.days ^ d.bit })}
          >
            {d.short}
          </Chip>
        ))}
        <span className="meta ms-auto">{s.lastRun === null ? t("automation.neverRan") : t("automation.lastRun", { when: ago(s.lastRun) })}</span>
      </div>
      <div className="auto-row-sub">
        <span className="auto-label">{t("automation.conditions")}</span>
        <Select<string>
          aria-label={t("automation.whenIdle")}
          value={String(s.idleMin)}
          onChange={(v) => onChange({ idleMin: Number(v) })}
          options={IDLES.map((m) => ({ value: String(m), label: m === 0 ? t("automation.anyTime") : t("automation.idleFor", { min: m }) }))}
        />
        <Checkbox checked={s.onPower} onChange={(onPower) => onChange({ onPower })} label={<span className="text-[13px]">{t("automation.onPower")}</span>} />
      </div>
    </li>
  );
}

function Follows({ list, accounts, onChange }: { list: Follow[]; accounts: AccountSummary[]; onChange: (l: Follow[]) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const usable = accounts.filter((a) => a.status === "valid");
  const add = async () => {
    const n = name.trim().replace(/^@/, "");
    if (!n || busy) return;
    setBusy(true);
    try {
      const u = await api.userLookup(n);
      if (list.some((f) => f.userId === u.userId)) {
        setName("");
        return;
      }
      onChange([...list, { id: newId(), enabled: true, userId: u.userId, username: u.username, accountIds: [], moveRunning: true, notify: false, also: [] }]);
      setName("");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const update = (id: string, patch: Partial<Follow>) => onChange(list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  return (
    <section className="panel auto-section" aria-labelledby="auto-follows">
      <div className="auto-bar">
        <span className="auto-icon" aria-hidden="true"><Icon name="accounts" size={16} /></span>
        <div className="flex-1 min-w-0">
          <h2 id="auto-follows" className="section-title">{t("automation.follows")}</h2>
          <p className="text-[13px] text-fg-2">{t("automation.followsHint")}</p>
        </div>
      </div>
      <form
        className="auto-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input
          leading="search"
          aria-label={t("automation.username")}
          placeholder={t("automation.username")}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
        <Button size="md" variant="primary" icon="plus" type="submit" busy={busy} disabled={!name.trim() || list.length >= 20}>{t("automation.follow")}</Button>
      </form>
      {list.length === 0 ? (
        <p className="auto-empty">{t("automation.noFollows")}</p>
      ) : (
        <ul className="auto-list">
          {list.map((f) => (
            <FollowRow key={f.id} f={f} accounts={usable} onChange={(p) => update(f.id, p)} onRemove={() => onChange(list.filter((x) => x.id !== f.id))} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FollowRow({ f, accounts, onChange, onRemove }: { f: Follow; accounts: AccountSummary[]; onChange: (p: Partial<Follow>) => void; onRemove: () => void }) {
  const id = useId();
  const toggle = (a: number) => onChange({ accountIds: f.accountIds.includes(a) ? f.accountIds.filter((x) => x !== a) : [...f.accountIds, a] });
  const none = f.accountIds.length === 0;
  return (
    <li className={`auto-row ${f.enabled ? "" : "auto-off"}`}>
      <div className="auto-row-main">
        {/* Nobody to send: nothing to turn on yet. */}
        <Switch label={t("automation.followOn")} checked={f.enabled && !(none && !f.notify)} disabled={none && !f.notify} onChange={(enabled) => onChange({ enabled })} />
        <div className="min-w-0">
          <div className="font-medium truncate priv">@{f.username}{(f.also ?? []).length > 0 && <span className="meta"> {t("automation.groupFollow", { names: (f.also ?? []).map((u) => `@${u.username}`).join(", ") })}</span>}</div>
          <div className="meta">{none ? (f.notify ? t("automation.onlyTell") : t("automation.noAccounts")) : t("automation.sending", { count: f.accountIds.length })}</div>
        </div>
        <IconButton icon="trash" size="sm" label={t("automation.remove")} className="ms-auto" onClick={onRemove} />
      </div>
      <div className="auto-row-sub" role="group" aria-labelledby={`${id}-acc`}>
        <span id={`${id}-acc`} className="auto-label">{t("automation.accounts")}</span>
        {accounts.map((a) => (
          <Chip key={a.id} small pressed={f.accountIds.includes(a.id)} onClick={() => toggle(a.id)} className="auto-acc">
            <Avatar account={a} size={16} />
            <span className="truncate">{accountName(a)}</span>
          </Chip>
        ))}
      </div>
      <AlsoPlayers f={f} onChange={onChange} />
      <div className="auto-row-sub">
        <Checkbox checked={f.notify} onChange={(notify) => onChange({ notify })} label={<span className="text-[13px]">{t("automation.notify")}</span>} />
        <Checkbox checked={f.moveRunning} onChange={(moveRunning) => onChange({ moveRunning })} label={<span className="text-[13px]">{t("automation.moveRunning")}</span>} />
      </div>
    </li>
  );
}

/** A group follow: more players, whichever of them is in a game is followed. */
function AlsoPlayers({ f, onChange }: { f: Follow; onChange: (p: Partial<Follow>) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const also = f.also ?? [];
  const add = async () => {
    const n = name.trim().replace(/^@/, "");
    if (!n || busy || also.length >= 9) return;
    setBusy(true);
    try {
      const u = await api.userLookup(n);
      if (u.userId !== f.userId && !also.some((x) => x.userId === u.userId)) onChange({ also: [...also, { userId: u.userId, username: u.username }] });
      setName("");
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auto-row-sub">
      <span className="auto-label">{t("automation.alsoPlayers")}</span>
      {also.map((u) => (
        <Chip key={u.userId} small pressed onClick={() => onChange({ also: also.filter((x) => x.userId !== u.userId) })} className="auto-acc" aria-label={t("automation.alsoRemove", { name: u.username })}>
          <span className="truncate priv">@{u.username}</span>
          <Icon name="x" size={11} />
        </Chip>
      ))}
      {also.length < 9 && (
        <form
          className="inline-flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Input aria-label={t("automation.alsoAdd")} placeholder={t("automation.alsoAdd")} value={name} maxLength={40} className="w-40" onChange={(e) => setName(e.target.value)} />
          <IconButton icon="plus" size="sm" label={t("automation.alsoAdd")} type="submit" disabled={!name.trim() || busy} />
        </form>
      )}
    </div>
  );
}
