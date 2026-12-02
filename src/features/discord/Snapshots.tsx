import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api";
import { qk, useInstances, useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Segmented } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";
import { isRunning } from "../launch/Running";

const EVERY = [0, 15, 30, 60, 180, 720];

/** Pictures of every running client, posted to the webhook: now, and on a timer. */
export function Snapshots() {
  const settings = useSettings().data;
  const set = useSetSettings();
  const hook = useQuery({ queryKey: qk.discord, queryFn: api.discordGet }).data;
  const running = (useInstances().data ?? []).filter(isRunning).length;
  const [busy, setBusy] = useState(false);
  if (!settings) return null;
  const ready = !!hook?.configured;
  const send = async () => {
    setBusy(true);
    try {
      const n = await api.discordSnapshots();
      toast(t("snap.sent", { n }));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const label = (m: number) => (m === 0 ? t("snap.off") : m < 60 ? t("snap.everyMin", { n: m }) : t("snap.everyH", { n: m / 60 }));
  return (
    <section className="panel flex flex-col gap-3 p-4 my-4" aria-labelledby="dc-snaps">
      <div className="flex items-start gap-3">
        <Icon name="camera" size={18} className="text-accent-text mt-0.5" />
        <div className="flex-1 min-w-0">
          <h2 id="dc-snaps" className="section-title">{t("snap.title")}</h2>
          <p className="text-[13px] text-fg-2">{t("snap.hint")}</p>
        </div>
        <Button size="md" icon="send" busy={busy} disabled={!ready || running === 0} onClick={() => void send()}>
          {t("snap.sendNow")}
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium">{t("snap.every")}</span>
        <Segmented label={t("snap.every")} value={settings.snapshotEveryMin} options={EVERY.map((m) => ({ value: m, label: label(m) }))} onChange={(snapshotEveryMin) => set.mutate({ snapshotEveryMin })} />
      </div>
      <p className="meta">{!ready ? t("snap.needHook") : running === 0 ? t("snap.noClients") : t("snap.note")}</p>
    </section>
  );
}
