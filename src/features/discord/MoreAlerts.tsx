import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type PushStatus } from "../../api";
import { t, type Key } from "../../i18n";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";

const QK = ["pushStatus"] as const;
type Kind = "telegram" | "pushover";
const TEXT: Record<Kind, { title: Key; a: Key; b: Key; hint: Key; aHolder: string; bHolder: string }> = {
  telegram: { title: "push.telegram", a: "push.telegramToken", b: "push.telegramChat", hint: "push.telegramHint", aHolder: "123456789:AA…", bHolder: "123456789 / @channel" },
  pushover: { title: "push.pushover", a: "push.pushoverUser", b: "push.pushoverApp", hint: "push.pushoverHint", aHolder: "u…", bHolder: "a…" },
};

/** Telegram and Pushover: the same alerts as Discord's and ntfy's (the switches below). Their tokens
 * are kept encrypted and never shown again; only whether each is set. */
export function MoreAlerts() {
  const status = useQuery({ queryKey: QK, queryFn: api.pushStatus }).data;
  return (
    <section className="panel flex flex-col gap-3 p-4 my-4" aria-labelledby="more-alerts">
      <div className="flex items-start gap-3">
        <Icon name="bell" size={18} className="text-accent-text mt-0.5" />
        <div className="flex-1 min-w-0">
          <h2 id="more-alerts" className="section-title">{t("push.title")}</h2>
          <p className="text-[13px] text-fg-2">{t("push.hint")}</p>
        </div>
      </div>
      <Target kind="telegram" status={status} />
      <Target kind="pushover" status={status} />
    </section>
  );
}

function Target({ kind, status }: { kind: Kind; status?: PushStatus }) {
  const qc = useQueryClient();
  const tx = TEXT[kind];
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const on = !!status?.[kind];
  async function save(clear: boolean) {
    setBusy("save");
    try {
      qc.setQueryData(QK, await api.pushSet(kind, clear ? "" : a, clear ? "" : b));
      setA("");
      setB("");
      toast(clear ? t("push.removed") : t("push.saved"));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  }
  async function test() {
    setBusy("test");
    await api.pushTest(kind).then(() => toast(t("push.sent")), toastError);
    setBusy(null);
  }
  return (
    <div className="push-target">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-medium flex-1">{t(tx.title)}</span>
        {on && (
          <>
            <span className="meta">{kind === "telegram" && status?.telegramChat ? t("push.onChat", { chat: status.telegramChat }) : t("push.on")}</span>
            <Button size="sm" busy={busy === "test"} onClick={() => void test()}>{t("push.test")}</Button>
            <Button size="sm" variant="ghost" onClick={() => void save(true)}>{t("push.remove")}</Button>
          </>
        )}
      </div>
      {!on && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(false);
          }}
        >
          <Input className="flex-1 min-w-[200px]" mono type="password" autoComplete="off" spellCheck={false} aria-label={t(tx.a)} placeholder={`${t(tx.a)}: ${tx.aHolder}`} value={a} onChange={(e) => setA(e.target.value)} />
          <Input className="flex-1 min-w-[160px]" mono spellCheck={false} aria-label={t(tx.b)} placeholder={`${t(tx.b)}: ${tx.bHolder}`} value={b} onChange={(e) => setB(e.target.value)} />
          <Button size="md" variant="primary" type="submit" busy={busy === "save"} disabled={!a.trim() || !b.trim()}>{t("push.save")}</Button>
        </form>
      )}
      {!on && <p className="meta">{t(tx.hint)}</p>}
    </div>
  );
}
