import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type Favourite, type Rule, type RuleThen, type RuleWhen } from "../../api";
import { t, type Key } from "../../i18n";
import { Chip } from "../../ui/Bits";
import { Button, IconButton } from "../../ui/Button";
import { Switch } from "../../ui/controls";
import { Input, Select } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";
import { EVERY_DAY, hhmm, minuteOf, weekdays } from "./time";
import { ago } from "../accounts/shared";

const MAX_RULES = 20;
const WHENS: Record<RuleWhen["kind"], Key> = {
  crashes: "rules.when.crashes",
  disconnects: "rules.when.disconnects",
  fewerClients: "rules.when.fewerClients",
  groupShout: "rules.when.groupShout",
  away: "rules.when.away",
  power: "rules.when.power",
  players: "rules.when.players",
};
const THENS: Record<RuleThen["kind"], Key> = {
  notify: "rules.then.notify",
  launchFavourite: "rules.then.launchFavourite",
  closeAll: "rules.then.closeAll",
  discord: "rules.then.discord",
  setRule: "rules.then.setRule",
  run: "rules.then.run",
};
const AWAY = [5, 10, 15, 30, 60, 120];
/** Fired rules shown under the list (the activity log keeps them all). */
const HISTORY = 8;

type Template = { key: Key; when: RuleWhen; then: RuleThen };
/** Common rules, one click away (a favourite is picked by the row afterwards). */
const TEMPLATES: Template[] = [
  { key: "rules.tpl.crashes", when: { kind: "crashes", count: 3, minutes: 10 }, then: { kind: "notify" } },
  { key: "rules.tpl.refill", when: { kind: "fewerClients", count: 5 }, then: { kind: "launchFavourite", favouriteId: 0 } },
  { key: "rules.tpl.disconnects", when: { kind: "disconnects", count: 5, minutes: 30 }, then: { kind: "closeAll" } },
  { key: "rules.tpl.shout", when: { kind: "groupShout", groupId: 0, name: "" }, then: { kind: "notify" } },
];
const COUNTS = [1, 2, 3, 5, 10];
const MINUTES = [5, 10, 15, 30, 60, 120];
const CLIENTS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50];

const newId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 36);

/** A fresh "when" of a kind, keeping what fits from the one before. */
function whenOf(kind: RuleWhen["kind"], was: RuleWhen): RuleWhen {
  const count = "count" in was ? was.count : 3;
  const minutes = "minutes" in was ? was.minutes : 10;
  switch (kind) {
    case "crashes":
    case "disconnects":
      return { kind, count: Math.min(count, 10), minutes };
    case "fewerClients":
      return { kind, count: Math.max(1, count) };
    case "groupShout":
      return { kind, groupId: 0, name: "" };
    case "away":
      return { kind, minutes: AWAY.includes(minutes) ? minutes : 10 };
    case "power":
      return { kind, battery: true };
    case "players":
      return { kind, placeId: 0, name: "", above: false, count: 10 };
  }
}

/** A fresh "then" of a kind. */
function thenOf(kind: RuleThen["kind"], favourites: Favourite[], others: Rule[]): RuleThen {
  switch (kind) {
    case "launchFavourite":
      return { kind, favouriteId: favourites[0]?.id ?? 0 };
    case "discord":
      return { kind, text: t("rules.discordDefault") };
    case "setRule":
      return { kind, ruleId: others[0]?.id ?? "", enabled: false };
    case "run":
      return { kind, path: "", approved: false };
    default:
      return { kind };
  }
}

/** One rule's short description, for picking it in another rule. */
const ruleLabel = (r: Rule, i: number) => `${i + 1}. ${t(WHENS[r.when.kind])}`;

/** Automation's rules: when something happens (crashes, disconnects, too few clients, a group's
 * shout), tell you, launch a favourite or close every client. Run by the backend (`rules.rs`). */
export function Rules({ list, favourites, onChange }: { list: Rule[]; favourites: Favourite[]; onChange: (l: Rule[]) => void }) {
  const update = (id: string, patch: Partial<Rule>) => onChange(list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = (tpl?: Template) => {
    const then = tpl?.then.kind === "launchFavourite" ? { kind: "launchFavourite" as const, favouriteId: favourites[0]?.id ?? 0 } : (tpl?.then ?? { kind: "notify" as const });
    onChange([...list, { id: newId(), enabled: true, when: tpl?.when ?? { kind: "crashes", count: 3, minutes: 10 }, then, lastFired: null, days: 0, fromMin: 0, toMin: 0 }]);
  };
  const history = (useQuery({ queryKey: ["audit"], queryFn: api.auditList }).data ?? []).filter((e) => e.kind === "rule.fired").slice(0, HISTORY);
  return (
    <section className="panel auto-section" aria-labelledby="auto-rules">
      <div className="auto-bar">
        <span className="auto-icon" aria-hidden="true"><Icon name="bolt" size={16} /></span>
        <div className="flex-1 min-w-0">
          <h2 id="auto-rules" className="section-title">{t("rules.title")}</h2>
          <p className="text-[13px] text-fg-2">{t("rules.hint")}</p>
        </div>
        <Button size="md" variant="primary" icon="plus" onClick={() => add()} disabled={list.length >= MAX_RULES}>{t("rules.add")}</Button>
      </div>
      {list.length < MAX_RULES && (
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label={t("rules.templates")}>
          <span className="auto-label">{t("rules.templates")}</span>
          {TEMPLATES.map((tpl) => (
            <Chip key={tpl.key} small onClick={() => add(tpl)}>{t(tpl.key)}</Chip>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p className="auto-empty">{t("rules.none")}</p>
      ) : (
        <ul className="auto-list">
          {list.map((r) => (
            <RuleRow key={r.id} r={r} list={list} favourites={favourites} onChange={(p) => update(r.id, p)} onRemove={() => onChange(list.filter((x) => x.id !== r.id))} />
          ))}
        </ul>
      )}
      {history.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="auto-label">{t("rules.history")}</span>
          <ul className="flex flex-col gap-0.5 text-[13px]">
            {history.map((e) => (
              <li key={e.id} className="flex gap-2">
                <span className="meta flex-none w-24">{ago(e.at)}</span>
                <span className="min-w-0">{e.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function RuleRow({ r, list, favourites, onChange, onRemove }: { r: Rule; list: Rule[]; favourites: Favourite[]; onChange: (p: Partial<Rule>) => void; onRemove: () => void }) {
  const others = list.filter((x) => x.id !== r.id);
  const w = r.when;
  const num = (n: number[], v: number, label: string, set: (v: number) => void) => (
    <Select<string> aria-label={label} value={String(v)} onChange={(x) => set(Number(x))} options={[...new Set([...n, v])].sort((a, b) => a - b).map((x) => ({ value: String(x), label: String(x) }))} />
  );
  const noShout = (w.kind === "groupShout" && w.groupId <= 0) || (w.kind === "players" && w.placeId <= 0);
  const noFav = r.then.kind === "launchFavourite" && !favourites.some((f) => r.then.kind === "launchFavourite" && f.id === r.then.favouriteId);
  return (
    <li className={`auto-row ${r.enabled ? "" : "auto-off"}`}>
      <div className="auto-row-main">
        <Switch label={t("rules.on")} checked={r.enabled && !noShout && !noFav} disabled={noShout || noFav} onChange={(enabled) => onChange({ enabled })} />
        <div className="auto-row-sub !p-0 flex-1 min-w-0" role="group" aria-label={t("rules.when")}>
          <span className="auto-label">{t("rules.when")}</span>
          <Select<RuleWhen["kind"]>
            aria-label={t("rules.when")}
            value={w.kind}
            onChange={(k) => onChange({ when: whenOf(k, w) })}
            options={(Object.keys(WHENS) as RuleWhen["kind"][]).map((k) => ({ value: k, label: t(WHENS[k]) }))}
          />
          {(w.kind === "crashes" || w.kind === "disconnects") && (
            <>
              {num(COUNTS, w.count, t("rules.times"), (count) => onChange({ when: { ...w, count } }))}
              <span className="text-[13px] text-fg-2">{t("rules.timesWithin")}</span>
              {num(MINUTES, w.minutes, t("rules.minutes"), (minutes) => onChange({ when: { ...w, minutes } }))}
              <span className="text-[13px] text-fg-2">{t("rules.minutes")}</span>
            </>
          )}
          {w.kind === "fewerClients" && num(CLIENTS, w.count, t("rules.clients"), (count) => onChange({ when: { ...w, count } }))}
          {w.kind === "away" && (
            <>
              {num(AWAY, w.minutes, t("rules.minutes"), (minutes) => onChange({ when: { kind: "away", minutes } }))}
              <span className="text-[13px] text-fg-2">{t("rules.awayMinutes")}</span>
            </>
          )}
          {w.kind === "power" && (
            <Select<string>
              aria-label={t("rules.when.power")}
              value={w.battery ? "battery" : "plugged"}
              onChange={(v) => onChange({ when: { kind: "power", battery: v === "battery" } })}
              options={[
                { value: "battery", label: t("rules.onBattery") },
                { value: "plugged", label: t("rules.pluggedIn") },
              ]}
            />
          )}
          {w.kind === "players" && <PlayersGame w={w} onChange={(when) => onChange({ when })} />}
          {w.kind === "groupShout" && <ShoutGroup w={w} onPick={(groupId, name) => onChange({ when: { kind: "groupShout", groupId, name } })} />}
        </div>
        <IconButton icon="trash" size="sm" label={t("rules.remove")} className="ms-auto" onClick={onRemove} />
      </div>
      <div className="auto-row-sub" role="group" aria-label={t("rules.then")}>
        <span className="auto-label">{t("rules.then")}</span>
        <Select<RuleThen["kind"]>
          aria-label={t("rules.then")}
          value={r.then.kind}
          onChange={(k) =>
            k === "run"
              ? void pickProgram().then((path) => path && onChange({ then: { kind: "run", path, approved: false } }))
              : onChange({ then: thenOf(k, favourites, others) })
          }
          options={(Object.keys(THENS) as RuleThen["kind"][]).filter((k) => k !== "setRule" || others.length > 0).map((k) => ({ value: k, label: t(THENS[k]) }))}
        />
        {r.then.kind === "launchFavourite" &&
          (favourites.length ? (
            <Select<string>
              aria-label={t("rules.favourite")}
              value={String(r.then.favouriteId)}
              onChange={(v) => onChange({ then: { kind: "launchFavourite", favouriteId: Number(v) } })}
              options={favourites.map((f) => ({ value: String(f.id), label: f.name }))}
            />
          ) : (
            <span className="text-[13px] text-attention">{t("rules.noFavourites")}</span>
          ))}
        {r.then.kind === "setRule" && (
          <>
            <Select<string>
              aria-label={t("rules.then.setRule")}
              value={r.then.enabled ? "on" : "off"}
              onChange={(v) => r.then.kind === "setRule" && onChange({ then: { ...r.then, enabled: v === "on" } })}
              options={[
                { value: "on", label: t("rules.switchOn") },
                { value: "off", label: t("rules.switchOff") },
              ]}
            />
            <Select<string>
              aria-label={t("rules.whichRule")}
              value={r.then.ruleId}
              onChange={(ruleId) => r.then.kind === "setRule" && onChange({ then: { ...r.then, ruleId } })}
              options={list.flatMap((x, i) => (x.id === r.id ? [] : [{ value: x.id, label: ruleLabel(x, i) }]))}
            />
          </>
        )}
        {r.then.kind === "run" && <RunProgram r={r} path={r.then.path} approved={r.then.approved} onPath={(path) => onChange({ then: { kind: "run", path, approved: false } })} />}
        {r.then.kind === "discord" && <DiscordText text={r.then.text} onSave={(text) => onChange({ then: { kind: "discord", text } })} />}
        <span className="meta ms-auto">{r.lastFired === null ? t("rules.neverFired") : t("rules.lastFired", { when: ago(r.lastFired) })}</span>
        <Button size="sm" variant="ghost" icon="play" onClick={() => api.ruleTest(r.id).then(() => toast(t("rules.tested"), "ok"), toastError)}>{t("rules.test")}</Button>
      </div>
      <RuleWindow r={r} onChange={onChange} />
    </li>
  );
}

/** A group (community) by its id, its name looked up. */
function ShoutGroup({ w, onPick }: { w: Extract<RuleWhen, { kind: "groupShout" }>; onPick: (groupId: number, name: string) => void }) {
  const [text, setText] = useState(w.groupId > 0 ? String(w.groupId) : "");
  const [busy, setBusy] = useState(false);
  const id = Number(/(\d{1,15})/.exec(text)?.[1] ?? 0);
  const look = async () => {
    if (!id) return;
    setBusy(true);
    try {
      onPick(id, await api.groupName(id));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  if (w.groupId > 0 && w.name) {
    return (
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="font-medium truncate">{w.name}</span>
        <IconButton icon="pencil" size="sm" label={t("rules.changeGroup")} onClick={() => onPick(0, "")} />
      </span>
    );
  }
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        void look();
      }}
    >
      <Input aria-label={t("rules.groupId")} placeholder={t("rules.groupId")} value={text} maxLength={120} className="w-48" onChange={(e) => setText(e.target.value)} />
      <Button size="sm" type="submit" busy={busy} disabled={!id}>{t("rules.lookUp")}</Button>
    </form>
  );
}

/** Days and hours a rule may fire in (none picked: any time). */
function RuleWindow({ r, onChange }: { r: Rule; onChange: (p: Partial<Rule>) => void }) {
  const id = useId();
  const days = weekdays();
  const [from, setFrom] = useState(hhmm(r.fromMin));
  const [to, setTo] = useState(hhmm(r.toMin));
  const allDay = r.fromMin === r.toMin;
  const time = (v: string, set: (v: string) => void, was: number, key: "fromMin" | "toMin", label: string) => (
    <Input
      type="time"
      className="auto-time"
      aria-label={label}
      value={v}
      onChange={(e) => set(e.target.value)}
      onBlur={() => {
        const m = minuteOf(v);
        if (m === null) set(hhmm(was));
        else if (m !== was) onChange({ [key]: m });
      }}
    />
  );
  return (
    <div className="auto-row-sub" role="group" aria-labelledby={`${id}-when`}>
      <span id={`${id}-when`} className="auto-label">{t("rules.only")}</span>
      <Chip small pressed={r.days === 0} onClick={() => onChange({ days: 0 })}>{t("automation.everyDay")}</Chip>
      <span className="auto-sep" aria-hidden="true" />
      {days.map((d) => (
        <Chip key={d.bit} small pressed={r.days !== 0 && (r.days & d.bit) !== 0} aria-label={d.long} onClick={() => { const next = r.days ^ d.bit; onChange({ days: next === EVERY_DAY ? 0 : next }); }}>
          {d.short}
        </Chip>
      ))}
      <span className="auto-sep" aria-hidden="true" />
      <Chip small pressed={allDay} onClick={() => (allDay ? (setFrom("21:00"), setTo("02:00"), onChange({ fromMin: 21 * 60, toMin: 2 * 60 })) : (setFrom("00:00"), setTo("00:00"), onChange({ fromMin: 0, toMin: 0 })))}>
        {t("rules.allDay")}
      </Chip>
      {!allDay && (
        <span className="flex items-center gap-1.5 text-[13px]">
          {time(from, setFrom, r.fromMin, "fromMin", t("rules.from"))}
          <span aria-hidden="true">–</span>
          {time(to, setTo, r.toMin, "toMin", t("rules.to"))}
        </span>
      )}
    </div>
  );
}

/** A Discord rule's own words, saved when the field is left. */
function DiscordText({ text, onSave }: { text: string; onSave: (t: string) => void }) {
  const [v, setV] = useState(text);
  return (
    <Input
      aria-label={t("rules.discordText")}
      placeholder={t("rules.discordText")}
      value={v}
      maxLength={300}
      className="w-72"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() && v.trim() !== text && onSave(v.trim())}
    />
  );
}

/** A program picked with Windows' file dialog (null: none picked). */
async function pickProgram(): Promise<string | null> {
  try {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const p = await open({ multiple: false, directory: false, filters: [{ name: t("rules.programs"), extensions: ["exe", "bat", "cmd"] }] });
    return typeof p === "string" ? p : null;
  } catch (e) {
    toastError(e);
    return null;
  }
}

/** A rule's program: picked with Windows' file dialog, then approved on this PC (`rule_approve_run`). */
function RunProgram({ r, path, approved, onPath }: { r: Rule; path: string; approved: boolean; onPath: (p: string) => void }) {
  const pick = async () => {
    const p = await pickProgram();
    if (p) onPath(p);
  };
  const approve = () => api.ruleApproveRun(r.id).then((ok) => ok && toast(t("rules.approved"), "ok"), toastError);
  const name = path.split(/[\\/]/).pop() ?? path;
  return (
    <span className="flex items-center gap-1.5 min-w-0">
      {path ? <code className="text-xs truncate max-w-56" title={path}>{name}</code> : null}
      <Button size="sm" icon="folder" onClick={() => void pick()}>{path ? t("rules.change") : t("rules.pickProgram")}</Button>
      {path && !approved && (
        <Button size="sm" variant="primary" icon="shield" onClick={() => void approve()}>
          {t("rules.approve")}
        </Button>
      )}
      {path && approved && <span className="meta">{t("rules.approvedTag")}</span>}
    </span>
  );
}

/** A player-count rule: the game (by its link or place id), over or under, and the count. */
function PlayersGame({ w, onChange }: { w: Extract<RuleWhen, { kind: "players" }>; onChange: (w: RuleWhen) => void }) {
  const [text, setText] = useState(w.placeId ? String(w.placeId) : "");
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const id = Number(/(\d{3,})/.exec(text)?.[1] ?? 0);
    if (!id) return;
    setBusy(true);
    try {
      const g = await api.gameInfo(id);
      onChange({ ...w, placeId: id, name: g.name });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {w.placeId > 0 ? (
        <button type="button" className="tag" onClick={() => onChange({ ...w, placeId: 0, name: "" })} title={t("rules.playersChange")}>
          {w.name || w.placeId}
        </button>
      ) : (
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void pick();
          }}
        >
          <Input value={text} placeholder={t("rules.playersGame")} aria-label={t("rules.playersGame")} className="w-48" onChange={(e) => setText(e.target.value)} />
          <Button size="sm" type="submit" busy={busy} disabled={!/\d{3,}/.test(text)}>{t("rules.playersPick")}</Button>
        </form>
      )}
      <Select<string>
        aria-label={t("rules.when.players")}
        value={w.above ? "over" : "under"}
        onChange={(v) => onChange({ ...w, above: v === "over" })}
        options={[
          { value: "under", label: t("rules.playersUnder") },
          { value: "over", label: t("rules.playersOver") },
        ]}
      />
      <Input type="number" min={1} max={50000000} value={w.count} aria-label={t("rules.playersCount")} className="w-24" onChange={(e) => onChange({ ...w, count: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
      <span className="text-[13px] text-fg-2">{t("rules.playersCount")}</span>
    </>
  );
}
