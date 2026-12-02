import { useEffect, useState } from "react";
import type { AccountSummary } from "../../api";
import { t } from "../../i18n";
import { readStored, writeStored } from "../../ui/stored";
import { toast } from "../../ui/Toast";
import { useUiStore } from "../../ui/uiStore";
import { dayKey, dueReminders, parseChecklists } from "./checklist";
import { accountName } from "./shared";

const TOLD = "voidmanager.remindedDay";
const SHOWN = 3;

/** Accounts' reminders (a checklist item with a day) pop up once a day, from their day until
 * ticked: in a notice, so the notification centre keeps them. Looked at every half hour. */
export function useReminders(accounts: AccountSummary[] | undefined, unlocked: boolean) {
  const store = useUiStore("checklists", parseChecklists);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30 * 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!unlocked || !accounts || !store.value) return;
    const today = dayKey();
    if (readStored(TOLD) === String(today)) return;
    const due = dueReminders(store.value, today).filter((d) => accounts.some((a) => a.id === d.accountId));
    if (!due.length) return;
    writeStored(TOLD, String(today));
    const names = new Map(accounts.map((a) => [a.id, accountName(a)]));
    for (const d of due.slice(0, SHOWN)) toast(t("checklist.reminder", { name: names.get(d.accountId) ?? "", text: d.item.text }));
    if (due.length > SHOWN) toast(t("checklist.moreReminders", { n: due.length - SHOWN }));
  }, [unlocked, accounts, store.value, tick]);
}
