import "../stats/stats.css";
import "./phone.css";
import { useEffect, useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { useQueryClient } from "@tanstack/react-query";
import { api, asError } from "../../api";
import { qk, useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { friendly, toast } from "../../ui/Toast";
import { RemotePanel } from "../remote/RemotePanel";

/** "https://voidmanager.example.com" from what was typed (a bare host gets https://), or null. */
export function serverOf(text: string): string | null {
  const s = text.trim().replace(/\/+$/, "");
  if (!s) return null;
  const withScheme = /^[a-z]+:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password || u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) return null;
    return `https://${u.host}`;
  } catch {
    return null;
  }
}

/** VoidManager on your phone: your own VoidManager server (one deploy, from anywhere), then pairing phones. */
export function PhoneView() {
  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="stats-page">
        <header>
          <h1 className="page-title">{t("app.nav.phone")}</h1>
          <p className="page-sub">{t("phoneApp.hint")}</p>
        </header>
        <ServerCard />
        <RemotePanel />
      </div>
    </main>
  );
}

/** Where your VoidManager server is, checked before it's kept; how to make one when there's none. */
function ServerCard() {
  const qc = useQueryClient();
  const settings = useSettings().data;
  const set = useSetSettings();
  const saved = settings?.remote.serverUrl ?? "";
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setText(saved), [saved]);
  if (!settings) return null;
  const url = serverOf(text);
  const save = async () => {
    if (!url) return setError(t("phoneApp.badUrl"));
    setBusy(true);
    setError(null);
    try {
      await api.remoteServerCheck(url);
      await set.mutateAsync({ remote: { ...settings.remote, serverUrl: url } });
      await qc.invalidateQueries({ queryKey: qk.remote });
      toast(t("phoneApp.connected"));
    } catch (e) {
      setError(friendly(asError(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel stats-section" aria-labelledby="phone-server">
      <div className="flex items-start gap-3">
        <Icon name="phone" size={20} className="text-accent-text mt-0.5" />
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 id="phone-server" className="section-title">{t("phoneApp.server")}</h2>
          <p className="text-[13px] text-fg-2">{t("phoneApp.serverHint")}</p>
        </div>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Input className="flex-1 min-w-[260px]" mono spellCheck={false} placeholder="https://voidmanager.example.com" aria-label={t("phoneApp.server")} value={text} onChange={(e) => (setText(e.target.value), setError(null))} />
        <Button type="submit" variant={saved ? "secondary" : "primary"} size="md" busy={busy} disabled={!text.trim() || url === saved}>
          {t("phoneApp.checkSave")}
        </Button>
      </form>
      {error && <p role="alert" className="alert text-[13px]">{error}</p>}
      {saved && !error && (
        <div className="phone-ok">
          <span className="status-mark" data-shape="circle" style={{ color: "var(--ok)" }} aria-hidden="true" />
          <span className="text-[13px]">{t("phoneApp.pageAt")}</span>
          <code className="mono text-[13px] truncate">{saved}/</code>
          <Button size="sm" variant="ghost" icon="copy" onClick={() => void writeText(`${saved}/`).then(() => toast(t("common.copied")))}>
            {t("common.copy")}
          </Button>
        </div>
      )}
      <details className="phone-how" open={!saved}>
        <summary>{t("phoneApp.howTitle")}</summary>
        <ol className="phone-steps">
          <li>
            <b>{t("phoneApp.step1")}</b>
            <span>{t("phoneApp.step1Text")}</span>
          </li>
          <li>
            <b>{t("phoneApp.step2")}</b>
            <span>{t("phoneApp.step2Text")}</span>
          </li>
          <li>
            <b>{t("phoneApp.step3")}</b>
            <span>{t("phoneApp.step3Text")}</span>
          </li>
          <li>
            <b>{t("phoneApp.step4")}</b>
            <span>{t("phoneApp.step4Text")}</span>
          </li>
        </ol>
        <p className="meta">{t("phoneApp.private")}</p>
      </details>
    </section>
  );
}
