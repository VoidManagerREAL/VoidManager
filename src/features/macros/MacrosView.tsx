import "../stats/stats.css";
import "./macros.css";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, asError, type AccountSummary, type Macro, type MacroStep } from "../../api";
import type { ColorTrigger } from "../../bindings/ColorTrigger";
import { useThumbnail } from "../dashboard/useThumbnail";
import { useAccounts, useInstances, useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Segmented, Switch } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Input } from "../../ui/Field";
import { HotkeyField } from "../../ui/HotkeyField";
import { Icon } from "../../ui/Icon";
import { friendly, toast, toastError } from "../../ui/Toast";
import { accountName } from "../accounts/shared";
import { AccountPicker } from "../launch/AccountPicker";
import { fromShareCode, keyName, MAX_STEPS, shareCode, STARTERS, summaryOf, TEMPLATES, type StepKind } from "./steps";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { RecordDialog } from "./RecordDialog";

const RUNNING = ["macrosRunning"];
const EVERY = [0, 1, 5, 10, 15, 30, 60];

/** Which macros run now, kept fresh by macros://changed. */
function useRunning() {
  const qc = useQueryClient();
  useEffect(() => {
    const off = listen("macros://changed", () => void qc.invalidateQueries({ queryKey: RUNNING }));
    return () => void off.then((f) => f());
  }, [qc]);
  return useQuery({ queryKey: RUNNING, queryFn: api.macrosRunning, refetchInterval: 5000 }).data ?? [];
}

/** Macros: key presses, typed text, clicks and waits played into your clients. */
export function MacrosView() {
  const settings = useSettings().data;
  const accounts = useAccounts().data ?? [];
  const set = useSetSettings();
  const running = useRunning();
  const [editing, setEditing] = useState<Macro | null>(null);
  const [recording, setRecording] = useState(false);
  const [picking, setPicking] = useState(false);
  const list = settings?.macros ?? [];
  const save = (next: Macro[]) => set.mutateAsync({ macros: next });
  const run = (m: Macro) => (running.includes(m.id) ? api.macroStop(m.id) : api.macroRun(m.id)).catch(toastError);
  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="stats-page">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="page-title">{t("app.nav.macros")}</h1>
            <p className="page-sub">{t("macros.hint")}</p>
          </div>
          <div className="flex items-center gap-2">
            {running.length > 0 && (
              <Button size="md" icon="stop" onClick={() => void api.macrosStopAll()}>
                {t("macros.stopAll")}
              </Button>
            )}
            <Button size="md" icon="sliders" disabled={list.length >= 30} onClick={() => setPicking(true)}>
              {t("macros.fromTemplate")}
            </Button>
            <Button size="md" icon="record" disabled={list.length >= 30} onClick={() => setRecording(true)}>
              {t("macros.record")}
            </Button>
            <Button variant="primary" size="md" icon="plus" disabled={list.length >= 30} onClick={() => setEditing({ id: "", name: "", steps: [STARTERS.key()], times: 1, everyMin: 0, accounts: [], trigger: null })}>
              {t("macros.new")}
            </Button>
          </div>
        </header>
        {list.length === 0 ? (
          <section className="panel stats-section macro-empty">
            <Icon name="keyboard" size={28} />
            <p className="font-medium">{t("macros.none")}</p>
            <p className="text-[13px] text-fg-2 max-w-[52ch]">{t("macros.noneHint")}</p>
          </section>
        ) : (
          <ul className="macro-list">
            {list.map((m) => {
              const on = running.includes(m.id);
              return (
                <li key={m.id} className="panel macro-row" data-on={on || undefined}>
                  <Button variant={on ? "secondary" : "primary"} size="md" icon={on ? "stop" : "play"} onClick={() => void run(m)} aria-label={on ? t("macros.stopName", { name: m.name }) : t("macros.runName", { name: m.name })}>
                    {on ? t("macros.stop") : t("macros.run")}
                  </Button>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-medium truncate">
                      {m.name}
                      {on && <span className="macro-live" aria-hidden="true" />}
                    </span>
                    <span className="meta truncate">{summary(m, accounts.filter((a) => m.accounts.includes(a.id)).map(accountName))}</span>
                  </div>
                  <IconButton icon="pencil" label={t("macros.editName", { name: m.name })} onClick={() => setEditing(m)} />
                  <IconButton icon="link" label={t("macros.shareName", { name: m.name })} onClick={() => writeText(shareCode(m)).then(() => toast(t("macros.shareCopied")), toastError)} />
                  <IconButton icon="copy" label={t("macros.copyName", { name: m.name })} disabled={list.length >= 30} onClick={() => void save([...list, { ...m, id: "", name: copyName(m.name, list) }]).catch(toastError)} />
                  <IconButton icon="trash" label={t("macros.deleteName", { name: m.name })} onClick={() => void save(list.filter((x) => x.id !== m.id)).catch(toastError)} />
                </li>
              );
            })}
          </ul>
        )}
        {settings && (
          <section className="panel stats-section">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <span className="font-medium">{t("macros.stopKey")}</span>
                <span className="text-xs text-fg-3">{t("macros.stopKeyHint")}</span>
              </div>
              <HotkeyField label={t("macros.stopKey")} value={settings.macroStopHotkey} onCommit={(macroStopHotkey) => set.mutateAsync({ macroStopHotkey })} />
            </div>
          </section>
        )}
      </div>
      <Dialog open={picking} onClose={() => setPicking(false)} title={t("macros.fromTemplate")} width={480}>
        {picking && (
          <TemplatePicker
            onPick={(m) => {
              setPicking(false);
              setEditing({ ...m, name: uniqueName(m.name, list) });
            }}
          />
        )}
      </Dialog>
      {recording && (
        <RecordDialog
          onClose={() => setRecording(false)}
          onDone={(steps) => {
            setRecording(false);
            setEditing({ id: "", name: recordedName(list), steps, times: 1, everyMin: 0, accounts: [], trigger: null });
          }}
        />
      )}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? t("macros.edit") : t("macros.new")} width={620}>
        {editing && (
          <Editor
            initial={editing}
            accounts={accounts}
            onCancel={() => setEditing(null)}
            onSave={async (m) => {
              await save(editing.id ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m]);
              setEditing(null);
            }}
          />
        )}
      </Dialog>
    </main>
  );
}

const summary = (m: Macro, names: string[]) =>
  summaryOf(m, names, {
    steps: (n) => t("macros.nSteps", { n }),
    times: (n) => t("macros.nTimes", { n }),
    every: (n) => t("macros.everyMin", { n }),
    all: t("macros.allClients"),
  });

function uniqueName(name: string, list: Macro[]) {
  return list.some((m) => m.name.toLowerCase() === name.toLowerCase()) ? copyName(name, list) : name;
}

/** The built-in macros, and a box for a share code. */
function TemplatePicker({ onPick }: { onPick: (m: Macro) => void }) {
  const [code, setCode] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <div className="dlg-body flex flex-col gap-3">
      <ul className="macro-tpls">
        {TEMPLATES.map((tp) => (
          <li key={tp.id}>
            <button
              type="button"
              className="macro-tpl"
              onClick={() => onPick({ id: "", name: t(tp.name as Parameters<typeof t>[0]), steps: tp.steps, times: tp.times, everyMin: tp.everyMin, accounts: [], trigger: null })}
            >
              <span className="font-medium">{t(tp.name as Parameters<typeof t>[0])}</span>
              <span className="text-[13px] text-fg-3">{t(`${tp.name}Hint` as Parameters<typeof t>[0])}</span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const m = fromShareCode(code);
          if (m) onPick(m);
          else setBad(true);
        }}
      >
        <span className="label">{t("macros.pasteCode")}</span>
        <span className="flex gap-2">
          <Input value={code} invalid={bad} placeholder="VMM1.…" onChange={(e) => (setCode(e.target.value), setBad(false))} className="mono flex-1" />
          <Button type="submit" disabled={!code.trim()}>{t("macros.useCode")}</Button>
        </span>
        {bad && <span role="alert" className="alert text-[13px]">{t("macros.badCode")}</span>}
      </form>
    </div>
  );
}

function recordedName(list: Macro[]) {
  for (let n = 1; ; n++) {
    const name = t("macros.recordedName", { n });
    if (!list.some((m) => m.name.toLowerCase() === name.toLowerCase())) return name;
  }
}

function copyName(name: string, list: Macro[]) {
  for (let n = 2; ; n++) {
    const next = `${name} ${n}`.slice(0, 40);
    if (!list.some((m) => m.name.toLowerCase() === next.toLowerCase())) return next;
  }
}

/** A macro's name, steps (added, edited, moved, removed), repeats and clients. */
function Editor({ initial, accounts, onSave, onCancel }: { initial: Macro; accounts: AccountSummary[]; onSave: (m: Macro) => Promise<void>; onCancel: () => void }) {
  const [m, setM] = useState<Macro>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const step = (i: number, s: MacroStep) => setM({ ...m, steps: m.steps.map((x, j) => (j === i ? s : x)) });
  const move = (i: number, by: number) => {
    const steps = [...m.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + by, 0, s!);
    setM({ ...m, steps });
  };
  return (
    <form
      className="dlg-body flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSave(m);
        } catch (err) {
          setError(friendly(asError(err)));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input aria-label={t("macros.name")} placeholder={t("macros.name")} value={m.name} maxLength={40} autoFocus onChange={(e) => setM({ ...m, name: e.target.value })} />
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium">{t("macros.steps")}</span>
        <ol className="macro-steps">
          {m.steps.map((s, i) => (
            <li key={i} className="macro-step">
              <span className="macro-step-n" aria-hidden="true">{i + 1}</span>
              <StepFields s={s} onChange={(n) => step(i, n)} />
              <div className="flex items-center ms-auto">
                <IconButton icon="chevron" className="rotate-180" size="sm" label={t("macros.up")} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="chevron" size="sm" label={t("macros.down")} disabled={i === m.steps.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon="x" size="sm" label={t("macros.removeStep")} disabled={m.steps.length === 1 && !m.trigger?.notify} onClick={() => setM({ ...m, steps: m.steps.filter((_, j) => j !== i) })} />
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(STARTERS) as StepKind[]).map((k) => (
            <Button key={k} size="sm" icon="plus" disabled={m.steps.length >= MAX_STEPS} onClick={() => setM({ ...m, steps: [...m.steps, STARTERS[k]()] })}>
              {t(`macros.add.${k}`)}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          {t("macros.times")}
          <Input type="number" min={1} max={999} value={m.times} className="w-24" onChange={(e) => setM({ ...m, times: Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 1))) })} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{t("macros.repeat")}</span>
          <Segmented
            label={t("macros.repeat")}
            value={m.everyMin}
            options={EVERY.map((n) => ({ value: n, label: n === 0 ? t("macros.once") : t("macros.everyMin", { n }) }))}
            onChange={(everyMin) => setM({ ...m, everyMin })}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">{t("macros.clients")}</span>
        <Segmented
          label={t("macros.clients")}
          value={m.accounts.length ? "some" : "all"}
          options={[
            { value: "all", label: t("macros.allClients") },
            { value: "some", label: t("macros.someClients") },
          ]}
          onChange={(v) => setM({ ...m, accounts: v === "all" ? [] : accounts.slice(0, 1).map((a) => a.id) })}
        />
        {m.accounts.length > 0 && <AccountPicker variant="chips" accounts={accounts} picked={m.accounts} onPicked={(accounts) => setM({ ...m, accounts })} label={t("macros.clients")} />}
      </div>
      <TriggerFields trigger={m.trigger} onChange={(trigger) => setM({ ...m, trigger })} />
      <p className="meta">{t("macros.how")}</p>
      {error && <p role="alert" className="alert text-[13px]">{error}</p>}
      <div className="dlg-foot">
        <Button onClick={onCancel}>{t("common.cancel")}</Button>
        <Button variant="primary" type="submit" busy={busy} disabled={!m.name.trim()}>{t("macros.save")}</Button>
      </div>
    </form>
  );
}

/** "Run when a colour shows": a spot and a colour, picked by clicking a running client's live
 * picture, or typed in. */
function TriggerFields({ trigger, onChange }: { trigger: ColorTrigger | null; onChange: (t: ColorTrigger | null) => void }) {
  const instances = (useInstances().data ?? []).filter((i) => i.state === "inGame");
  const [which, setWhich] = useState(0);
  const inst = instances[which] ?? instances[0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const covered = useRef(false);
  useThumbnail(trigger ? (inst?.id ?? "") : "", canvas, 5, covered);
  // The frame takes the picture's own shape, so a spot on it is a spot on the picture.
  const [ratio, setRatio] = useState("16 / 9");
  useEffect(() => {
    const id = window.setInterval(() => {
      const c = canvas.current;
      if (c && c.width > 1 && c.height > 1) setRatio(`${c.width} / ${c.height}`);
    }, 500);
    return () => clearInterval(id);
  }, []);
  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvas.current;
    if (!c || !trigger) return;
    const r = c.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    const px = c.getContext("2d")?.getImageData(Math.round(x * (c.width - 1)), Math.round(y * (c.height - 1)), 1, 1).data;
    const hex = px ? "#" + [px[0], px[1], px[2]].map((v) => v!.toString(16).padStart(2, "0")).join("") : trigger.color;
    onChange({ ...trigger, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, color: hex });
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-[13px] font-medium">{t("macros.trigger")}</span>
          <span className="text-xs text-fg-3">{t("macros.triggerHint")}</span>
        </span>
        <Switch label={t("macros.trigger")} checked={!!trigger} onChange={(on) => onChange(on ? { x: 0.5, y: 0.5, color: "#ffffff", tolerance: 8, cooldownS: 10, notify: false } : null)} />
      </label>
      {trigger && (
        <div className="macro-trigger">
          {inst ? (
            <>
              <div className="macro-trigger-frame" style={{ aspectRatio: ratio }}>
                <canvas ref={canvas} className="macro-trigger-pic" onClick={pick} aria-label={t("macros.triggerPick")} />
                <span className="macro-trigger-dot" style={{ left: `${trigger.x * 100}%`, top: `${trigger.y * 100}%`, background: trigger.color }} aria-hidden="true" />
              </div>
              {instances.length > 1 && (
                <button type="button" className="chip chip-sm macro-trigger-next" onClick={() => setWhich((which + 1) % instances.length)}>
                  {t("macros.triggerNext")}
                </button>
              )}
            </>
          ) : (
            <p className="text-[13px] text-fg-3 p-3">{t("macros.triggerNoClient")}</p>
          )}
        </div>
      )}
      {trigger && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-[13px]">
            {t("macros.triggerColour")}
            <input type="color" className="macro-colour" value={trigger.color} onChange={(e) => onChange({ ...trigger, color: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {t("macros.triggerX")}
            <Num label={t("macros.triggerX")} unit={"%"} value={Math.round(trigger.x * 100)} min={0} max={100} onChange={(n) => onChange({ ...trigger, x: n / 100 })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {t("macros.triggerY")}
            <Num label={t("macros.triggerY")} unit={"%"} value={Math.round(trigger.y * 100)} min={0} max={100} onChange={(n) => onChange({ ...trigger, y: n / 100 })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {t("macros.triggerTolerance")}
            <Num label={t("macros.triggerTolerance")} unit={"%"} value={trigger.tolerance} min={0} max={100} onChange={(tolerance) => onChange({ ...trigger, tolerance })} />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {t("macros.triggerCooldown")}
            <Num label={t("macros.triggerCooldown")} unit={t("macros.triggerSeconds")} value={trigger.cooldownS} min={1} max={3600} onChange={(cooldownS) => onChange({ ...trigger, cooldownS })} />
          </label>
          <label className="flex items-center gap-2 text-[13px] self-end pb-2" title={t("macros.triggerNotifyHint")}>
            <Switch label={t("macros.triggerNotify")} checked={trigger.notify} onChange={(notify) => onChange({ ...trigger, notify })} />
            {t("macros.triggerNotify")}
          </label>
        </div>
      )}
    </div>
  );
}

/** One step's own fields, with its kind as the first choice. */
function StepFields({ s, onChange }: { s: MacroStep; onChange: (s: MacroStep) => void }) {
  const kind = (
    <select className="field macro-kind" aria-label={t("macros.kind")} value={s.kind} onChange={(e) => onChange(STARTERS[e.target.value as StepKind]())}>
      {(Object.keys(STARTERS) as StepKind[]).map((k) => (
        <option key={k} value={k}>{t(`macros.kind.${k}`)}</option>
      ))}
    </select>
  );
  switch (s.kind) {
    case "key":
      return (
        <>
          {kind}
          <KeyCapture value={s.key} onChange={(key) => onChange({ ...s, key })} />
          <Num label={t("macros.holdMs")} value={s.holdMs} min={30} max={10000} unit="ms" onChange={(holdMs) => onChange({ ...s, holdMs })} />
        </>
      );
    case "text":
      return (
        <>
          {kind}
          <Input aria-label={t("macros.text")} placeholder={t("macros.textPlaceholder")} value={s.text} maxLength={200} className="flex-1 min-w-[10rem]" onChange={(e) => onChange({ ...s, text: e.target.value })} />
        </>
      );
    case "click":
      return (
        <>
          {kind}
          <Num label={t("macros.x")} value={Math.round(s.x * 100)} min={0} max={100} unit="%" onChange={(x) => onChange({ ...s, x: x / 100 })} />
          <Num label={t("macros.y")} value={Math.round(s.y * 100)} min={0} max={100} unit="%" onChange={(y) => onChange({ ...s, y: y / 100 })} />
          <select className="field macro-kind" aria-label={t("macros.button")} value={s.right ? "r" : "l"} onChange={(e) => onChange({ ...s, right: e.target.value === "r" })}>
            <option value="l">{t("macros.left")}</option>
            <option value="r">{t("macros.right")}</option>
          </select>
        </>
      );
    case "press":
      return (
        <>
          {kind}
          <KeyCapture value={s.key} onChange={(key) => onChange({ ...s, key })} />
          <select className="field macro-kind" aria-label={t("macros.kind.press")} value={s.down ? "d" : "u"} onChange={(e) => onChange({ ...s, down: e.target.value === "d" })}>
            <option value="d">{t("macros.keyDown")}</option>
            <option value="u">{t("macros.keyUp")}</option>
          </select>
        </>
      );
    case "wait":
      return (
        <>
          {kind}
          <Num label={t("macros.waitMs")} value={s.ms} min={10} max={600000} unit="ms" onChange={(ms) => onChange({ ...s, ms })} />
        </>
      );
    case "repeat":
      return (
        <>
          {kind}
          <span className="text-[13px] text-fg-2">{t("macros.repeatBack")}</span>
          <Num label={t("macros.repeatBack")} value={s.back} min={1} max={MAX_STEPS} unit={t("macros.repeatSteps")} onChange={(back) => onChange({ ...s, back })} />
          <Num label={t("macros.repeatTimes")} value={s.times} min={1} max={999} unit="×" onChange={(times) => onChange({ ...s, times })} />
        </>
      );
    case "ifColor":
      return (
        <>
          {kind}
          <Num label={t("macros.x")} value={Math.round(s.x * 100)} min={0} max={100} unit="%" onChange={(x) => onChange({ ...s, x: x / 100 })} />
          <Num label={t("macros.y")} value={Math.round(s.y * 100)} min={0} max={100} unit="%" onChange={(y) => onChange({ ...s, y: y / 100 })} />
          <input type="color" className="macro-colour" aria-label={t("macros.triggerColour")} value={s.color} onChange={(e) => onChange({ ...s, color: e.target.value })} />
          <Num label={t("macros.triggerTolerance")} value={s.tolerance} min={0} max={100} unit="%" onChange={(tolerance) => onChange({ ...s, tolerance })} />
          <span className="text-[13px] text-fg-2">{t("macros.ifSkip")}</span>
          <Num label={t("macros.ifSkip")} value={s.skip} min={1} max={50} unit={t("macros.repeatSteps")} onChange={(skip) => onChange({ ...s, skip })} />
        </>
      );
  }
}

function Num({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (n: number) => void }) {
  return (
    <span className="macro-num">
      <Input type="number" aria-label={label} title={label} min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || min))))} />
      <span className="meta">{unit}</span>
    </span>
  );
}

/** Click, then press the key: its name is kept ("W", "Space", "F1"). */
function KeyCapture({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const [listening, setListening] = useState(false);
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();
    const k = keyName(e.code);
    if (k) {
      onChange(k);
      setListening(false);
    }
  };
  return (
    <button type="button" className="field macro-key" aria-label={t("macros.keyLabel", { key: value })} data-listening={listening || undefined} onClick={() => setListening(true)} onBlur={() => setListening(false)} onKeyDown={onKeyDown}>
      {listening ? t("macros.pressKey") : value}
    </button>
  );
}

