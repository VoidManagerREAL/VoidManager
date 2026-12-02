import { useEffect, useState } from "react";
import { api } from "../../api";
import { useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Field";
import { Icon } from "../../ui/Icon";
import { toast, toastError } from "../../ui/Toast";

/** A long random topic: an ntfy topic is only as private as its name. */
const suggest = () => `https://ntfy.sh/voidmanager-${Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16)}`;

/** Phone alerts through ntfy: the same alerts as Discord's (the switches below), as push notifications. */
export function PhoneAlerts() {
  const saved = useSettings().data?.ntfyUrl ?? "";
  const set = useSetSettings();
  const [url, setUrl] = useState(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => setUrl(saved), [saved]);
  const dirty = url.trim() !== saved;
  return (
    <section className="panel flex flex-col gap-3 p-4 my-4" aria-labelledby="phone-alerts">
      <div className="flex items-start gap-3">
        <Icon name="bell" size={18} className="text-accent-text mt-0.5" />
        <div className="flex-1 min-w-0">
          <h2 id="phone-alerts" className="section-title">{t("phone.title")}</h2>
          <p className="text-[13px] text-fg-2">{t("phone.hint")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          className="flex-1 min-w-[260px]"
          mono
          placeholder="https://ntfy.sh/your-topic"
          aria-label={t("phone.url")}
          value={url}
          spellCheck={false}
          onChange={(e) => setUrl(e.target.value)}
        />
        {!url && <Button size="md" variant="ghost" onClick={() => setUrl(suggest())}>{t("phone.makeTopic")}</Button>}
        <Button
          size="md"
          busy={busy}
          disabled={!url.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await api.ntfyTest(url.trim());
              toast(t("phone.sent"));
            } catch (e) {
              toastError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("phone.test")}
        </Button>
        <Button size="md" variant="primary" disabled={!dirty} onClick={() => set.mutate({ ntfyUrl: url.trim() })}>
          {url.trim() ? t("phone.save") : t("phone.off")}
        </Button>
      </div>
      <p className="meta">{t("phone.steps")}</p>
    </section>
  );
}
