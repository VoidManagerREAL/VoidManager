import "./accounts.css";
import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useQuery } from "@tanstack/react-query";
import { api, type Browser, type SignInAdded, type SignInEnded } from "../../api";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Checkbox } from "../../ui/Field";
import { toast, toastError } from "../../ui/Toast";

/** Which of Chrome and Edge are installed (asked once). */
export function useBrowsers() {
  return useQuery({ queryKey: ["browsers"], queryFn: api.browsersInstalled, staleTime: Infinity }).data;
}

export const BROWSER_NAME: Record<Browser, string> = { chrome: "Chrome", edge: "Edge" };

/** Follows a browser session: the accounts it saved, and its end. */
export function useBrowserSession(onAdded?: (a: SignInAdded) => void) {
  const [on, setOn] = useState(false);
  const [added, setAdded] = useState<SignInAdded[]>([]);
  const cb = useRef(onAdded);
  cb.current = onAdded;
  useEffect(() => {
    const a = listen<SignInAdded>("browser-signin://added", (e) => {
      setAdded((l) => [...l, e.payload]);
      cb.current?.(e.payload);
    });
    const b = listen<SignInEnded>("browser-signin://ended", (e) => {
      setOn(false);
      if (e.payload.reason === "error" && e.payload.message) toast(e.payload.message, "error");
      if (e.payload.reason === "timeout") toast(t("browserSignIn.timeout"), "error");
    });
    return () => {
      void a.then((f) => f());
      void b.then((f) => f());
    };
  }, []);
  // Leaving the dialog ends the session: the browser closes, its profile goes.
  useEffect(() => () => void api.browserSignInStop().catch(() => {}), []);
  return { on, setOn, added, setAdded };
}

/** "Sign in with Chrome / Edge": opens the browser on Roblox's login in a profile of its own; every
 * account signed in there is saved. */
export function BrowserSignIn({ onAdded }: { onAdded: () => void }) {
  const browsers = useBrowsers();
  const [more, setMore] = useState(false);
  const { on, setOn, added, setAdded } = useBrowserSession(() => onAdded());
  const [which, setWhich] = useState<Browser>("chrome");
  if (!browsers || (!browsers.chrome && !browsers.edge)) return null;
  const start = (b: Browser) => {
    setWhich(b);
    setAdded([]);
    api
      .browserSignInStart(b, more)
      .then(() => setOn(true))
      .catch(toastError);
  };
  if (on) {
    return (
      <div role="status" className="browser-signin enter">
        <div className="live-bar" />
        <span className="font-medium">{t("browserSignIn.waiting", { browser: BROWSER_NAME[which] })}</span>
        <span className="text-[13px] text-fg-3">{more ? t("browserSignIn.waitingMore") : t("browserSignIn.waitingOne")}</span>
        {added.length > 0 && (
          <ul className="browser-signin-list">
            {added.map((a, i) => (
              <li key={i}>{a.updated ? t("browserSignIn.updated", { name: a.username }) : t("browserSignIn.added", { name: a.username })}</li>
            ))}
          </ul>
        )}
        <div>
          <Button size="sm" icon="stop" onClick={() => void api.browserSignInStop()}>
            {more && added.length > 0 ? t("browserSignIn.done") : t("browserSignIn.stop")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="browser-signin">
      <span className="text-[13px] text-fg-2">{t("browserSignIn.or")}</span>
      <div className="flex flex-wrap gap-2">
        {(["chrome", "edge"] as const)
          .filter((b) => browsers[b])
          .map((b) => (
            <Button key={b} icon="globe" onClick={() => start(b)}>
              {t("browserSignIn.with", { browser: BROWSER_NAME[b] })}
            </Button>
          ))}
      </div>
      <Checkbox checked={more} onChange={setMore} label={t("browserSignIn.more")} />
      {added.length > 0 && <p className="text-[13px] text-fg-3">{t("browserSignIn.saved", { count: added.length, n: added.length })}</p>}
    </div>
  );
}
