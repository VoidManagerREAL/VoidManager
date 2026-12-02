import { useState } from "react";
import { api, type Browser } from "../../api";
import { t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Segmented } from "../../ui/controls";
import { Dialog } from "../../ui/Dialog";
import { Checkbox, Input } from "../../ui/Field";
import { toast, toastError } from "../../ui/Toast";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { BROWSER_NAME, useBrowsers, useBrowserSession } from "./BrowserSignIn";
import { cryptoRand, makeBirthday, makePassword, makeUsername, usernameOk } from "./signup";

/** The sign-up helper: makes up a username, password and birthday (all editable), opens Roblox's
 * sign-up page in Chrome or Edge with them filled in, and saves the account once you've pressed
 * Sign up and solved Roblox's check yourself. */
export function SignUpDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t("signUp.title")} width={500}>
      {open && <Body onClose={onClose} onAdded={onAdded} />}
    </Dialog>
  );
}

function Body({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const browsers = useBrowsers();
  const [username, setUsername] = useState(() => makeUsername(cryptoRand));
  const [password, setPassword] = useState(() => makePassword(cryptoRand));
  const [birthday, setBirthday] = useState(() => makeBirthday(cryptoRand, new Date()));
  const [keep, setKeep] = useState(true);
  const [browser, setBrowser] = useState<Browser>("chrome");
  const { on, setOn, added } = useBrowserSession(() => onAdded());
  const choices = (["chrome", "edge"] as const).filter((b) => browsers?.[b]);
  const using = choices.includes(browser) ? browser : choices[0];
  const ok = usernameOk(username) && password.length >= 8;
  const date = `${birthday[0]}-${String(birthday[1]).padStart(2, "0")}-${String(birthday[2]).padStart(2, "0")}`;
  const done = added.length > 0;
  const open = () => {
    if (!using) return;
    api
      .browserSignUpStart(using, { username, password, birthday, keepPassword: keep })
      .then(() => setOn(true))
      .catch(toastError);
  };
  if (browsers && choices.length === 0) {
    return (
      <div className="dlg-body">
        <p className="text-fg-2">{t("signUp.noBrowser")}</p>
      </div>
    );
  }
  return (
    <>
      <div className="dlg-body flex flex-col gap-3">
        <p className="text-fg-2">{t("signUp.lead")}</p>
        <div className="signup-fields">
          <label className="flex flex-col gap-1.5">
            <span className="label">{t("signUp.username")}</span>
            <span className="flex gap-1.5">
              <Input value={username} maxLength={20} disabled={on} invalid={!usernameOk(username)} onChange={(e) => setUsername(e.target.value.trim())} className="mono flex-1" />
              <IconButton icon="refresh" label={t("signUp.another")} disabled={on} onClick={() => setUsername(makeUsername(cryptoRand))} />
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="label">{t("signUp.password")}</span>
            <span className="flex gap-1.5">
              <Input value={password} disabled={on} onChange={(e) => setPassword(e.target.value)} className="mono flex-1" autoComplete="off" spellCheck={false} />
              <IconButton icon="copy" label={t("signUp.copyPassword")} onClick={() => writeText(password).then(() => toast(t("signUp.copied")), toastError)} />
              <IconButton icon="refresh" label={t("signUp.another")} disabled={on} onClick={() => setPassword(makePassword(cryptoRand))} />
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="label">{t("signUp.birthday")}</span>
            <Input
              type="date"
              value={date}
              disabled={on}
              onChange={(e) => {
                const [y, m, d] = e.target.value.split("-").map(Number);
                if (y && m && d) setBirthday([y, m, d]);
              }}
              className="w-44"
            />
          </label>
        </div>
        <Checkbox checked={keep} onChange={setKeep} disabled={on} label={t("signUp.keepPassword")} />
        {choices.length > 1 && !on && !done && (
          <Segmented label={t("signUp.browser")} value={using!} options={choices.map((b) => ({ value: b, label: BROWSER_NAME[b] }))} onChange={setBrowser} />
        )}
        {on && !done && (
          <div role="status" className="browser-signin enter">
            <div className="live-bar" />
            <span className="font-medium">{t("signUp.yourTurn")}</span>
            <span className="text-[13px] text-fg-3">{t("signUp.yourTurnHint")}</span>
          </div>
        )}
        {done && <p role="status" className="signup-done">{t("signUp.saved", { name: added[0]!.username })}</p>}
        <p className="text-[13px] text-fg-3">{t("signUp.note")}</p>
      </div>
      <div className="dlg-foot">
        {done ? (
          <Button variant="primary" onClick={onClose}>{t("common.done")}</Button>
        ) : on ? (
          <Button icon="stop" onClick={() => void api.browserSignInStop()}>{t("browserSignIn.stop")}</Button>
        ) : (
          <>
            <Button onClick={onClose}>{t("common.cancel")}</Button>
            <Button variant="primary" icon="external" disabled={!ok || !using} onClick={open}>
              {t("signUp.open", { browser: BROWSER_NAME[using ?? "chrome"] })}
            </Button>
          </>
        )}
      </div>
    </>
  );
}
