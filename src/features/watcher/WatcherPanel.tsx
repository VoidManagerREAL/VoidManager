import "./watcher.css";
import { useMemo } from "react";
import type { Crash } from "../../api";
import { requestNavigation } from "../../app/navigation";
import { useAccounts, useCrashes, useInstances, useSetSettings, useSettings } from "../../data";
import { t, type Key } from "../../i18n";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { toastError } from "../../ui/Toast";
import { accountName, ago } from "../accounts/shared";
import { CRASH_KINDS } from "../crashes/kinds";
import { codeOf, digestOf, fixOf } from "./codes";

const DAY = 24 * 3_600_000;

/** What a recorded end was, in plain words: its code's meaning when it has one. */
export function meaningOf(c: Pick<Crash, "kind" | "reason">): string {
  const code = codeOf(c.reason);
  if (code !== null) return `${code}: ${t(`watch.code.${code}` as Key)}`;
  return t(CRASH_KINDS[c.kind]);
}

/** The Watcher: whether disconnected, crashed and frozen clients are brought back on their own,
 * and what it caught lately, with Roblox's codes in plain words. */
export function WatcherPanel() {
  const s = useSettings().data;
  const set = useSetSettings();
  const crashes = useCrashes().data ?? [];
  const accounts = useAccounts().data ?? [];
  const running = (useInstances().data ?? []).filter((i) => i.state !== "exited");
  const on = !!s?.autoRejoin && !!s?.autoRestartOnCrash;
  const recent = useMemo(() => crashes.filter((c) => Date.now() - c.at < DAY && c.kind !== "timed" && c.kind !== "mem"), [crashes]);
  const brought = running.reduce((n, i) => n + i.rejoins, 0);
  const digest = useMemo(() => digestOf(recent), [recent]);
  const name = (id: number) => {
    const a = accounts.find((x) => x.id === id);
    return a ? accountName(a) : "?";
  };
  const turn = (v: boolean) => set.mutateAsync({ autoRejoin: v, autoRestartOnCrash: v }).catch(toastError);
  return (
    <section className="panel watch" data-on={on || undefined} aria-labelledby="watch-title">
      <div className="watch-head">
        <span className="watch-shield" aria-hidden="true">
          <Icon name="shield" size={18} />
        </span>
        <div className="flex flex-col min-w-0 flex-1">
          <h2 id="watch-title" className="watch-title">{on ? t("watch.on") : t("watch.off")}</h2>
          <span className="text-[13px] text-fg-2">
            {on ? t("watch.guarding", { count: running.length, n: running.length }) : t("watch.offHint")}
            {on && brought > 0 && <> · {t("watch.brought", { count: brought, n: brought })}</>}
          </span>
        </div>
        <Button size="md" variant={on ? "secondary" : "primary"} onClick={() => void turn(!on)}>
          {on ? t("watch.turnOff") : t("watch.turnOn")}
        </Button>
      </div>
      {recent.length > 0 && (
        <p className="watch-digest">
          {(["disconnect", "crash", "hang"] as const)
            .filter((k) => digest.counts[k])
            .map((k) => t(`watch.digest.${k}`, { count: digest.counts[k], n: digest.counts[k] }))
            .join(", ")}
          {digest.worst && <> · {t("watch.digest.worst", { name: name(digest.worst.accountId), n: digest.worst.n })}</>}
        </p>
      )}
      {recent.length > 0 && (
        <ul className="watch-list" aria-label={t("watch.recent")}>
          {recent.slice(0, 6).map((c) => {
            const fix = fixOf(c.kind, c.reason);
            return (
              <li key={c.id} className="watch-row" data-kind={c.kind}>
                <span className="watch-dot" aria-hidden="true" />
                <span className="font-medium truncate">{name(c.accountId)}</span>
                <span className="text-fg-2 truncate flex-1">{meaningOf(c)}</span>
                <span className="meta whitespace-nowrap">{ago(c.at)}</span>
                {fix && <span className="watch-fix">{t(`watch.fix.${fix}` as Key)}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {recent.length === 0 && on && <p className="text-[13px] text-fg-3">{t("watch.quiet")}</p>}
      {crashes.length > 0 && (
        <div>
          <Button size="sm" variant="ghost" icon="chevron" onClick={() => requestNavigation("crashes")}>
            {t("watch.history")}
          </Button>
        </div>
      )}
    </section>
  );
}
