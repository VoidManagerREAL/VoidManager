import { useMemo, useState, useSyncExternalStore } from "react";
import type { AccountSummary, AccountStatus, Group } from "../../api";
import { t, type Key } from "../../i18n";
import { Chip } from "../../ui/Bits";
import { Button, IconButton } from "../../ui/Button";
import { Segmented } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Select } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { json, readStored, writeStored } from "../../ui/stored";
import { SWATCHES } from "./shared";
import { inSmart, MAX_RULES, MAX_SMART, NUMBER_KINDS, parseSmart, type Rule, type RuleCtx, type RuleKind, type SmartGroup } from "./smartRules";

// Smart groups live on this PC (they are rules, not accounts): like the columns and sort.
const KEY = "voidmanager.smartGroups";
const subs = new Set<() => void>();
let cache: { raw: string | null; list: SmartGroup[] } = { raw: null, list: [] };
function read(): SmartGroup[] {
  const raw = readStored(KEY);
  if (raw !== cache.raw) cache = { raw, list: parseSmart(json(raw)) };
  return cache.list;
}
function write(list: SmartGroup[]) {
  writeStored(KEY, list.length ? JSON.stringify(list) : null);
  subs.forEach((f) => f());
}
export function useSmartGroups(): SmartGroup[] {
  return useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), read);
}
export function saveSmartGroup(g: SmartGroup) {
  const list = read();
  write(list.some((x) => x.id === g.id) ? list.map((x) => (x.id === g.id ? g : x)) : [...list, g].slice(0, MAX_SMART));
}
export function removeSmartGroup(id: string) {
  write(read().filter((x) => x.id !== id));
}

const KIND_LABEL: Record<RuleKind, Key> = {
  status: "smart.kind.status",
  text: "smart.kind.text",
  inGroup: "smart.kind.inGroup",
  noGroup: "smart.kind.noGroup",
  favourite: "smart.kind.favourite",
  main: "smart.kind.main",
  playedWithin: "smart.kind.playedWithin",
  notPlayedFor: "smart.kind.notPlayedFor",
  robuxAtLeast: "smart.kind.robuxAtLeast",
  addedWithin: "smart.kind.addedWithin",
  running: "smart.kind.running",
};
const STATUSES: { value: AccountStatus; label: Key }[] = [
  { value: "valid", label: "smart.status.valid" },
  { value: "invalid", label: "health.signedOut" },
  { value: "challenged", label: "health.challenged" },
  { value: "unknown", label: "health.unchecked" },
];
const fresh = (kind: RuleKind, groups: Group[]): Rule =>
  kind === "status" ? { kind, value: "invalid" }
  : kind === "text" ? { kind, value: "" }
  : kind === "inGroup" ? { kind, value: groups[0]?.id ?? 0 }
  : kind === "robuxAtLeast" ? { kind, value: 1000 }
  : NUMBER_KINDS.includes(kind) ? { kind, value: 14 }
  : { kind };

/** Whether a smart group needs Robux or playtime read (so the list only asks when one does). */
export const needs = (list: SmartGroup[], kinds: RuleKind[]) => list.some((g) => g.rules.some((r) => kinds.includes(r.kind)));

/** The smart groups' chips, after the groups: a click filters, the pencil edits. */
export function SmartChips({ list, accounts, ctx, active, onPick, onEdit }: {
  list: SmartGroup[];
  accounts: AccountSummary[];
  ctx: RuleCtx;
  active: string | null;
  onPick: (id: string | null) => void;
  onEdit: (id: string | "new") => void;
}) {
  return (
    <>
      {list.map((g) => {
        const n = accounts.filter((a) => inSmart(a, g, ctx)).length;
        return (
          <span key={g.id} className="acc-chip relative inline-flex">
            <Chip pressed={active === g.id} className="pe-10" onClick={() => onPick(active === g.id ? null : g.id)} data-tip={t("smart.chipTip")}>
              <span aria-hidden="true" style={{ color: g.color }} className="flex"><Icon name="bolt" size={12} /></span>
              <span className="max-w-[180px] truncate">{g.name}</span>
              <span className="acc-chip-count absolute end-3.5 text-fg-3 font-normal tabular-nums">{n}</span>
            </Chip>
            <IconButton
              icon="pencil"
              size="sm"
              iconSize={13}
              label={t("smart.edit", { name: g.name })}
              className="acc-chip-edit absolute end-1 top-1/2 -translate-y-1/2"
              aria-haspopup="dialog"
              onClick={() => onEdit(g.id)}
            />
          </span>
        );
      })}
      {list.length < MAX_SMART && (
        <Button size="md" variant="ghost" icon="bolt" aria-haspopup="dialog" onClick={() => onEdit("new")}>{t("smart.newEllipsis")}</Button>
      )}
    </>
  );
}

function RuleRow({ rule, groups, onChange, onRemove }: { rule: Rule; groups: Group[]; onChange: (r: Rule) => void; onRemove: () => void }) {
  const kinds = (Object.keys(KIND_LABEL) as RuleKind[]).filter((k) => k !== "inGroup" || groups.length > 0);
  const numberLabel: Key = rule.kind === "robuxAtLeast" ? "smart.robux" : "smart.days";
  return (
    <li className="smart-rule">
      <Select
        aria-label={t("smart.not")}
        value={rule.not ? "not" : "is"}
        onChange={(v) => onChange({ ...rule, not: v === "not" || undefined })}
        options={[{ value: "is", label: t("smart.is") }, { value: "not", label: t("smart.isNot") }]}
        className="w-28"
      />
      <Select aria-label={t("smart.what")} value={rule.kind} onChange={(k) => onChange({ ...fresh(k, groups), not: rule.not })} options={kinds.map((k) => ({ value: k, label: t(KIND_LABEL[k]) }))} className="flex-1 min-w-[150px]" />
      {rule.kind === "status" && (
        <Select aria-label={t("smart.kind.status")} value={String(rule.value)} onChange={(v) => onChange({ ...rule, value: v })} options={STATUSES.map((s) => ({ value: s.value, label: t(s.label) }))} className="w-40" />
      )}
      {rule.kind === "inGroup" && (
        <Select aria-label={t("smart.kind.inGroup")} value={String(rule.value)} onChange={(v) => onChange({ ...rule, value: Number(v) })} options={groups.map((g) => ({ value: String(g.id), label: g.name }))} className="w-40" />
      )}
      {rule.kind === "text" && (
        <input className="field w-40" aria-label={t("smart.kind.text")} placeholder={t("smart.textPlaceholder")} maxLength={64} value={String(rule.value ?? "")} onChange={(e) => onChange({ ...rule, value: e.target.value })} />
      )}
      {NUMBER_KINDS.includes(rule.kind) && (
        <input
          className="field w-24 tabular-nums"
          type="number"
          min={0}
          max={rule.kind === "robuxAtLeast" ? 10_000_000 : 3650}
          aria-label={t(numberLabel)}
          title={t(numberLabel)}
          value={Number(rule.value ?? 0)}
          onChange={(e) => onChange({ ...rule, value: Math.max(0, Number(e.target.value) || 0) })}
        />
      )}
      <IconButton icon="x" size="sm" label={t("smart.removeRule")} onClick={onRemove} />
    </li>
  );
}

/** Makes or edits a smart group: its name and colour, its rules, all of them or any, and how many
 * accounts that picks right now. */
export function SmartGroupDialog({ editing, list, groups, accounts, ctx, onClose, onSaved }: {
  editing: string | "new" | null;
  list: SmartGroup[];
  groups: Group[];
  accounts: AccountSummary[];
  ctx: RuleCtx;
  onClose: () => void;
  onSaved: (id: string | null) => void;
}) {
  const existing = list.find((g) => g.id === editing);
  return (
    <Dialog open={editing !== null} onClose={onClose} title={existing ? t("smart.edit", { name: existing.name }) : t("smart.new")} width={620}>
      {editing !== null && <SmartForm key={editing} start={existing} count={list.length} groups={groups} accounts={accounts} ctx={ctx} onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}

function SmartForm({ start, count, groups, accounts, ctx, onClose, onSaved }: {
  start?: SmartGroup;
  count: number;
  groups: Group[];
  accounts: AccountSummary[];
  ctx: RuleCtx;
  onClose: () => void;
  onSaved: (id: string | null) => void;
}) {
  const [g, setG] = useState<SmartGroup>(
    () => start ?? { id: `s${Date.now().toString(36)}`, name: "", color: SWATCHES[(count + 4) % SWATCHES.length]!, any: false, rules: [{ kind: "status", value: "invalid" }] },
  );
  const [error, setError] = useState(false);
  const matching = useMemo(() => accounts.filter((a) => inSmart(a, g, ctx)).length, [accounts, g, ctx]);
  const set = (patch: Partial<SmartGroup>) => setG({ ...g, ...patch });
  function save() {
    if (!g.name.trim()) return setError(true);
    saveSmartGroup({ ...g, name: g.name.trim() });
    onSaved(g.id);
    onClose();
  }
  return (
    <form
      className="dlg-body flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <p className="text-fg-2 text-[13px]">{t("smart.intro")}</p>
      <div className="flex flex-col gap-1.5">
        <label className="label text-fg" htmlFor="smart-name">{t("accounts.groups.name")}</label>
        <input
          id="smart-name"
          className="field"
          maxLength={32}
          value={g.name}
          placeholder={t("smart.namePlaceholder")}
          aria-invalid={error || undefined}
          data-autofocus
          onChange={(e) => {
            set({ name: e.target.value });
            setError(false);
          }}
        />
        {error && <p role="alert" className="text-[13px] text-attention">{t("smart.nameNeeded")}</p>}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("accounts.groups.colour")}>
        {SWATCHES.map((c) => (
          <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={t("accounts.groups.colourValue", { color: c })} aria-pressed={c === g.color} onClick={() => set({ color: c })} />
        ))}
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <span className="label text-fg">{t("smart.match")}</span>
        <Segmented label={t("smart.match")} value={g.any ? "any" : "all"} options={[{ value: "all", label: t("smart.all") }, { value: "any", label: t("smart.any") }]} onChange={(v) => set({ any: v === "any" })} />
      </div>
      <ul className="flex flex-col gap-2">
        {g.rules.map((r, i) => (
          <RuleRow
            key={i}
            rule={r}
            groups={groups}
            onChange={(nr) => set({ rules: g.rules.map((x, j) => (j === i ? nr : x)) })}
            onRemove={() => set({ rules: g.rules.filter((_, j) => j !== i) })}
          />
        ))}
      </ul>
      {g.rules.length < MAX_RULES && (
        <Button size="sm" variant="ghost" icon="plus" className="self-start" onClick={() => set({ rules: [...g.rules, fresh("text", groups)] })}>{t("smart.addRule")}</Button>
      )}
      <p className="well px-3 py-2 text-[13px]" role="status">{t("smart.matching", { n: matching, of: accounts.length })}</p>
      <div className="flex items-center gap-2">
        {start && (
          <IconButton
            icon="trash"
            label={t("smart.delete")}
            className="acc-danger"
            onClick={() => {
              removeSmartGroup(start.id);
              onSaved(null);
              onClose();
            }}
          />
        )}
        <Button variant="ghost" className="ms-auto" onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="primary" type="submit">{start ? t("common.save") : t("accounts.groups.create")}</Button>
      </div>
    </form>
  );
}
