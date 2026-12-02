import "./float.css";
import { useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { QueryClientProvider } from "@tanstack/react-query";
import { api } from "../../api";
import { queryClient, useAccounts, useInstances, useMetrics } from "../../data";
import { t } from "../../i18n";
import { IconButton } from "../../ui/Button";
import { clientName } from "../dashboard/ClientCard";
import { useThumbnail } from "../dashboard/useThumbnail";

export type FloatData = { kind: "pip"; data: { id: string; name: string } } | { kind: "overlay"; data: null };

/** The small always-on-top windows (`pip_open`, `overlay_toggle`): rendered instead of the app. */
export function FloatView({ float }: { float: FloatData }) {
  return (
    <QueryClientProvider client={queryClient}>
      <div className="float-root">{float.kind === "pip" ? <Pip id={float.data.id} name={float.data.name} /> : <Overlay />}</div>
    </QueryClientProvider>
  );
}

function Bar({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="float-bar" data-tauri-drag-region>
      <span className="float-title truncate" data-tauri-drag-region>{title}</span>
      {children}
      <IconButton icon="x" size="sm" label={t("float.close")} onClick={() => void getCurrentWindow().close()} />
    </div>
  );
}

/** One client's live picture; a click plays it. */
function Pip({ id, name }: { id: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const covered = useRef(false);
  const { status, painted } = useThumbnail(id, canvas, 15, covered);
  const gone = useInstances().data?.some((i) => i.id === id && i.state !== "exited") === false;
  return (
    <>
      <Bar title={name}>
        <IconButton icon="play" size="sm" label={t("live.playName", { name })} onClick={() => void api.instanceShow(id, "focus").catch(() => {})} />
      </Bar>
      <button type="button" className="float-pic" onClick={() => void api.instanceShow(id, "focus").catch(() => {})} aria-label={t("live.playName", { name })}>
        <canvas ref={canvas} />
        {(gone || !painted || status === "minimized") && (
          <span className="float-note">{gone ? t("float.ended") : status === "minimized" ? t("dashboard.minimized") : t("dashboard.waitingPicture")}</span>
        )}
      </button>
    </>
  );
}

const STATE_KEY = { starting: "float.starting", joining: "float.joining", inGame: "float.inGame", disconnected: "float.disconnected", exited: "float.ended" } as const;

/** Every running client: name, state, CPU and memory. A click plays it. */
function Overlay() {
  const instances = (useInstances().data ?? []).filter((i) => i.state !== "exited");
  const accounts = useAccounts().data ?? [];
  const metrics = useMetrics().data ?? [];
  return (
    <>
      <Bar title={t("float.overlayTitle", { count: instances.length, n: instances.length })} />
      <ul className="float-list">
        {instances.length === 0 && <li className="float-empty">{t("live.none")}</li>}
        {instances.map((i) => {
          const m = metrics.find((x) => x.instanceId === i.id);
          const name = clientName(i, accounts.find((a) => a.id === i.accountId));
          return (
            <li key={i.id}>
              <button type="button" className="float-row" data-state={i.state} onClick={() => void api.instanceShow(i.id, "focus").catch(() => {})}>
                <span className="float-led" aria-hidden="true" />
                <span className="flex flex-col min-w-0 flex-1 text-start">
                  <span className="truncate font-medium">{name}</span>
                  <span className="float-meta">{t(STATE_KEY[i.state])}</span>
                </span>
                {m && (
                  <span className="float-meta text-end tabular-nums">
                    {m.cpuPct != null && <>{Math.round(m.cpuPct)}%<br /></>}
                    {Math.round(m.memoryMb)} MB
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
