import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type LocalApiInfo } from "../../../api";
import { useSetSettings } from "../../../data";
import { t } from "../../../i18n";
import { Button } from "../../../ui/Button";
import { Input } from "../../../ui/Field";
import { Switch } from "../../../ui/controls";
import { toast, toastError } from "../../../ui/Toast";
import { SettingRow } from "../kit/SettingRow";

const QK = ["localApi"] as const;
const DEFAULT_PORT = 47821;

/** The local API and OBS overlay (`local_api.rs`): on or off, its port, the overlay link and the
 * token. The token shows only while unlocked; copying puts it in the clipboard. */
export function LocalApiRow() {
  const qc = useQueryClient();
  const info = useQuery({ queryKey: QK, queryFn: api.localApiInfo, refetchInterval: (q) => ((q.state.data?.port ?? 0) !== 0 && !q.state.data?.running ? 3000 : false) }).data;
  const set = useSetSettings();
  const on = (info?.port ?? 0) !== 0;
  const [port, setPort] = useState("");
  const save = (p: number) =>
    set.mutate({ localApiPort: p }, { onSettled: () => setTimeout(() => void qc.invalidateQueries({ queryKey: QK }), 400) });
  const base = info && on ? `http://127.0.0.1:${info.port}` : "";
  const overlay = info?.token ? `${base}/overlay?token=${info.token}` : "";
  const copy = (text: string, done: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast(done, "ok"),
      () => toast(t("localApi.copyFailed"), "error"),
    );
  const renew = async () => {
    try {
      qc.setQueryData<LocalApiInfo>(QK, await api.localApiNewToken());
      toast(t("localApi.renewed"), "ok");
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <SettingRow
      id="localApi"
      detail={info && on ? <span className={info.error ? "alert" : "meta"}>{info.error ?? (info.running ? t("localApi.running", { url: base }) : t("localApi.starting"))}</span> : undefined}
      below={
        info &&
        on && (
          <div className="flex flex-col gap-2.5">
            <form
              className="flex items-center gap-2 flex-wrap"
              onSubmit={(e) => {
                e.preventDefault();
                const p = Number(port);
                if (p >= 1024 && p <= 65535 && p !== info.port) save(p);
              }}
            >
              <Input aria-label={t("localApi.port")} placeholder={String(info.port)} value={port} inputMode="numeric" maxLength={5} className="w-28" onChange={(e) => setPort(e.target.value.replace(/\D/g, ""))} />
              <Button size="sm" type="submit" disabled={!(Number(port) >= 1024 && Number(port) <= 65535) || Number(port) === info.port}>{t("localApi.changePort")}</Button>
            </form>
            {info.token ? (
              <div className="flex items-center gap-2 flex-wrap">
                <Button size="sm" icon="copy" onClick={() => void copy(overlay, t("localApi.overlayCopied"))}>{t("localApi.copyOverlay")}</Button>
                <Button size="sm" icon="copy" onClick={() => void copy(info.token, t("localApi.tokenCopied"))}>{t("localApi.copyToken")}</Button>
                <Button size="sm" icon="refresh" onClick={() => void renew()}>{t("localApi.newToken")}</Button>
              </div>
            ) : (
              <p className="meta">{t("localApi.unlockForToken")}</p>
            )}
          </div>
        )
      }
    >
      <Switch label={t("localApi.title")} checked={on} onChange={(v) => save(v ? DEFAULT_PORT : 0)} />
    </SettingRow>
  );
}
