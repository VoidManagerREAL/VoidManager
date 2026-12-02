import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, type MacroStep } from "../../api";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { toast, toastError } from "../../ui/Toast";

/** Records a run: while it's open, what you press and click in a Roblox client is noted. F8 (or
 * Stop) ends it, and the steps go to the editor. */
export function RecordDialog({ onClose, onDone }: { onClose: () => void; onDone: (steps: MacroStep[]) => void }) {
  const [state, setState] = useState<"starting" | "on" | "stopping">("starting");
  const [seconds, setSeconds] = useState(0);
  const started = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let alive = true;
    const offDone = listen<MacroStep[]>("recorder://done", (e) => {
      if (!alive) return;
      alive = false;
      if (e.payload.length === 0) {
        toast(t("macros.recordedNone"));
        onClose();
      } else done.current(e.payload);
    });
    api
      .macroRecordStart()
      .then(() => {
        started.current = Date.now();
        if (alive) setState("on");
      })
      .catch((e) => {
        toastError(e);
        onClose();
      });
    const tick = window.setInterval(() => started.current && setSeconds(Math.floor((Date.now() - started.current) / 1000)), 500);
    return () => {
      alive = false;
      clearInterval(tick);
      void offDone.then((f) => f());
      void api.macroRecordStop();
    };
  }, [onClose]);
  const stop = () => {
    setState("stopping");
    void api.macroRecordStop();
  };
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <Dialog open onClose={stop} title={t("macros.recording")} width={440}>
      <div className="dlg-body flex flex-col items-center gap-3 text-center">
        <div className="rec-orb" data-on={state === "on" || undefined} aria-hidden="true">
          <span />
        </div>
        <p className="rec-time" aria-live="off">{time}</p>
        <p className="text-fg-2 max-w-[36ch]">{t("macros.recordingHint")}</p>
      </div>
      <div className="dlg-foot">
        <Button variant="primary" icon="stop" busy={state !== "on"} onClick={stop}>
          {t("macros.recordStop")}
        </Button>
      </div>
    </Dialog>
  );
}
