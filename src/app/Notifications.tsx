import { Fragment, useState } from "react";
import { t } from "../i18n";
import { Button } from "../ui/Button";
import { Checkbox } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { Popover, useAnchor } from "../ui/Popover";
import { clearToasts, markToastsRead, setKeepNotices, useKeepNotices, usePastToasts } from "../ui/Toast";
import { ago } from "../features/accounts/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { fmtDate } from "../i18n";
import { toastError } from "../ui/Toast";

/** Do not disturb: holds back Discord, phone, Telegram and Pushover alerts for an hour or until
 * tomorrow morning; VoidManager's own notices still show here. */
function DoNotDisturb({ until, onSet }: { until: number | null; onSet: (until: number | null) => void }) {
  if (until && until > Date.now()) {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        <Icon name="moon" size={14} className="text-accent-text" />
        <span className="flex-1">{t("dnd.until", { when: fmtDate(until, { weekday: "short", hour: "numeric", minute: "2-digit" }) })}</span>
        <Button size="sm" variant="ghost" onClick={() => onSet(null)}>{t("dnd.off")}</Button>
      </div>
    );
  }
  const morning = new Date();
  morning.setDate(morning.getDate() + 1);
  morning.setHours(8, 0, 0, 0);
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="flex-1">{t("dnd.title")}</span>
      <Button size="sm" variant="ghost" onClick={() => onSet(Date.now() + 3_600_000)}>{t("dnd.hour")}</Button>
      <Button size="sm" variant="ghost" onClick={() => onSet(morning.getTime())}>{t("dnd.morning")}</Button>
    </div>
  );
}

type Filter = "all" | "error";

/** The bell in the title bar: every notice, newest first, with how many came since it was last
 * opened. Those of earlier runs (the last 7 days) sit under "Earlier", unless "Keep after restart"
 * is off. */
export function Notifications() {
  const { past, unread } = usePastToasts();
  const qc = useQueryClient();
  const dnd = useQuery({ queryKey: ["dnd"], queryFn: api.dndGet, refetchInterval: 60_000 });
  const quiet = (dnd.data ?? 0) > Date.now();
  const keep = useKeepNotices();
  const anchor = useAnchor();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const id = "notification-centre";
  const label = unread ? t("notices.titleUnread", { count: unread }) : t("notices.title");
  const errors = past.filter((p) => p.tone === "error").length;
  const shown = filter === "error" ? past.filter((p) => p.tone === "error") : past;
  const firstEarlier = shown.findIndex((p) => p.earlier);
  return (
    <>
      <button
        type="button"
        className="wc relative"
        popoverTarget={id}
        style={anchor.style}
        aria-label={label}
        data-tip={label}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Icon name={quiet ? "moon" : "bell"} size={16} />
        {unread > 0 && <span className="notice-dot" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>
      <Popover
        id={id}
        anchor={anchor.name}
        placement="below-end"
        role="dialog"
        label={t("notices.title")}
        className="w-[360px]"
        onToggle={(o) => {
          setOpen(o);
          if (o) markToastsRead();
        }}
      >
        <div className="flex items-center justify-between gap-2 px-2.5 pt-1.5 pb-2">
          <span className="font-medium">{t("notices.title")}</span>
          <span className="flex items-center gap-1">
            {errors > 0 && (
              <Button size="sm" variant="ghost" aria-pressed={filter === "error"} onClick={() => setFilter(filter === "error" ? "all" : "error")}>
                {filter === "error" ? t("notices.showAll") : t("notices.onlyProblems")}
              </Button>
            )}
            {past.length > 0 && <Button size="sm" variant="ghost" onClick={clearToasts}>{t("notices.clear")}</Button>}
          </span>
        </div>
        {shown.length === 0 ? (
          <p className="px-2.5 pb-3 text-[13px] text-fg-3">{t("notices.empty")}</p>
        ) : (
          <ul className="notice-list">
            {shown.map((p, i) => (
              <Fragment key={p.id}>
                {i === firstEarlier && <li className="notice-divider" role="presentation">{t("notices.earlier")}</li>}
                <li className="notice-item" data-tone={p.tone}>
                  <Icon name={p.tone === "error" ? "alert" : "check"} size={14} className={p.tone === "error" ? "text-attention flex-none mt-0.5" : "text-fg-3 flex-none mt-0.5"} />
                  <span className="flex-1 min-w-0 text-[13px] break-words selectable">{p.text}</span>
                  <span className="meta flex-none">{ago(p.at)}</span>
                </li>
              </Fragment>
            ))}
          </ul>
        )}
        <div className="notice-foot flex flex-col gap-2">
          <Checkbox checked={keep} onChange={setKeepNotices} label={t("notices.keep")} />
          <DoNotDisturb until={dnd.data ?? null} onSet={(until) => api.dndSet(until).then((v) => qc.setQueryData(["dnd"], v), toastError)} />
        </div>
      </Popover>
    </>
  );
}
