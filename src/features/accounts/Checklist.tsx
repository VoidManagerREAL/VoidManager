import { useState } from "react";
import type { AccountSummary } from "../../api";
import { fmtDate, t } from "../../i18n";
import { IconButton } from "../../ui/Button";
import { toastError } from "../../ui/Toast";
import { useUiStore } from "../../ui/uiStore";
import { dateOfDay, dayKey, dayOfInput, isDone, MAX_ITEMS, parseChecklists, toggled, type CheckItem } from "./checklist";
import { Section } from "./DetailOverview";

/** An account's to-dos ("claim the daily reward"). Daily ones come back unticked each day. Kept in the
 * encrypted database. */
export function AccountChecklist({ account: a }: { account: AccountSummary }) {
  const store = useUiStore("checklists", parseChecklists);
  const [text, setText] = useState("");
  const [daily, setDaily] = useState(true);
  // A reminder's day, as the date input has it ("" for none).
  const [on, setOn] = useState("");
  const all = store.value ?? {};
  const items = all[String(a.id)] ?? [];
  const today = dayKey();
  const put = (next: CheckItem[]) => {
    const copy = { ...all };
    if (next.length) copy[String(a.id)] = next;
    else delete copy[String(a.id)];
    store.save(copy).catch(toastError);
  };
  function add() {
    const v = text.trim();
    if (!v || items.length >= MAX_ITEMS) return;
    const due = dayOfInput(on);
    put([...items, { id: `c${Date.now().toString(36)}`, text: v.slice(0, 140), daily: daily && due === null, done: 0, ...(due !== null && { due }) }]);
    setText("");
    setOn("");
  }
  if (store.loading) return null;
  // A reminder whose day hasn't come isn't left for today.
  const left = items.filter((i) => !isDone(i, today) && !(i.due !== undefined && i.due > today)).length;
  return (
    <Section label={items.length ? t("checklist.titleLeft", { left, of: items.length }) : t("checklist.title")}>
      {items.length > 0 && (
        <ul className="flex flex-col gap-1">
          {items.map((i) => {
            const done = isDone(i, today);
            return (
              <li key={i.id} className="check-item" data-done={done || undefined}>
                <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                  <input type="checkbox" className="cb mt-0.5" checked={done} onChange={() => put(items.map((x) => (x.id === i.id ? toggled(x, today) : x)))} />
                  <span className="break-words min-w-0">{i.text}</span>
                </label>
                {i.daily && <span className="meta flex-none" title={t("checklist.dailyHint")}>{t("checklist.daily")}</span>}
                {i.due !== undefined && (
                  <span className="meta flex-none" style={!done && i.due <= today ? { color: "var(--attention)" } : undefined}>
                    {!done && i.due <= today ? t("checklist.due") : fmtDate(dateOfDay(i.due), { day: "numeric", month: "short" })}
                  </span>
                )}
                <IconButton icon="x" size="sm" iconSize={12} label={t("checklist.remove", { item: i.text })} onClick={() => put(items.filter((x) => x.id !== i.id))} />
              </li>
            );
          })}
        </ul>
      )}
      {items.length < MAX_ITEMS && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input className="field basis-full min-w-0" maxLength={140} placeholder={t("checklist.placeholder")} aria-label={t("checklist.add")} value={text} onChange={(e) => setText(e.target.value)} />
          <label className="flex items-center gap-1.5 text-[13px] text-fg-2 flex-none">
            <input type="checkbox" className="cb" checked={daily && !on} disabled={!!on} onChange={(e) => setDaily(e.target.checked)} />
            {t("checklist.daily")}
          </label>
          <input type="date" className="field flex-1 min-w-[9rem]" aria-label={t("checklist.remindOn")} title={t("checklist.remindHint")} value={on} onChange={(e) => setOn(e.target.value)} />
          <IconButton icon="plus" label={t("checklist.add")} type="submit" disabled={!text.trim()} />
        </form>
      )}
    </Section>
  );
}
