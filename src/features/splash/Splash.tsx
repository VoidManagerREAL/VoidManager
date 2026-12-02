import { useEffect, useState } from "react";
import { api } from "../../api";
import { t } from "../../i18n";
import { setSplashPhase, type SplashPhase } from "./phase";
import mark from "../../assets/voidmanager-mark.png";
import "./splash.css";

/** When the window grows: the animation settles at 2.3 s, then holds a moment. */
const GROW_MS = 2300 + 450;
/** Set once the splash has run: a webview reload doesn't play it again. */
const KEY = "voidmanager.splash";

function seen() {
  // A dev preview with ?splash=1 plays it again.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("splash")) return false;
  // Settings.skip_splash, from `main_window`: the window is already full size.
  if ((window as { __VOIDMANAGER_SKIP_SPLASH?: boolean }).__VOIDMANAGER_SKIP_SPLASH) return true;
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

// Decided before anything renders, so the island knows to wait for it.
const FIRST: SplashPhase = seen() ? "gone" : "play";
setSplashPhase(FIRST);

/** The start-up splash over the app: VoidManager's tile rises in, a purple-to-blue ring sweeps around it
 * and settles into a halo, the name wipes in with its line and a bar fills; then the window (opened
 * small by `splash::start`) grows into the app and this fades away. */
export function Splash() {
  const [state, setState] = useState<SplashPhase>(FIRST);

  useEffect(() => setSplashPhase(state), [state]);

  useEffect(() => {
    if (state !== "play") return;
    // Plays even with Windows' animation effects off (theme.css leaves the splash out).
    const grow = () => {
      try {
        sessionStorage.setItem(KEY, "1");
      } catch {
        // No storage: a reload plays it again.
      }
      // Fades once the window has grown, even if growing failed.
      api.splashDone().finally(() => setState("out"));
    };
    const t = setTimeout(grow, GROW_MS);
    return () => clearTimeout(t);
  }, [state]);

  if (state === "gone") return null;
  return (
    <div
      className={`splash ${state === "out" ? "out" : ""}`}
      data-tauri-drag-region
      onTransitionEnd={(e) => e.target === e.currentTarget && setState("gone")}
      aria-hidden="true"
    >
      <div className="splash-glow" />
      <svg className="splash-waves" viewBox="0 0 880 120" preserveAspectRatio="none" aria-hidden="true">
        <path className="w1" d="M0 70 C110 40 220 100 330 70 S550 40 660 70 S770 100 880 70 S1100 40 1210 70 L1210 120 L0 120 Z" />
        <path className="w2" d="M0 84 C120 60 240 108 360 84 S600 60 720 84 S840 108 960 84 S1200 60 1320 84 L1320 120 L0 120 Z" />
      </svg>
      <div className="splash-mark" data-tauri-drag-region>
        <div className="splash-ring" />
        <div className="splash-halo" />
        <img src={mark} width={104} height={104} alt="" draggable={false} />
      </div>
      <div className="splash-word" data-tauri-drag-region>
        <span>Void</span>Manager
      </div>
      <div className="splash-tag">{t("app.tagline")}</div>
      <div className="splash-bar">
        <i />
      </div>
      <div className="splash-ver">v{import.meta.env.APP_VERSION}</div>
    </div>
  );
}
