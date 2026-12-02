import type { AccountSummary } from "../../api";
import { useCrashes } from "../../data";
import { t } from "../../i18n";
import { health } from "./healthScore";

export { health };

/** The score as a small badge, its reasons in the tooltip. */
export function HealthBadge({ account }: { account: AccountSummary }) {
  const crashes = useCrashes().data ?? [];
  const { score, issues } = health(account, crashes);
  const tone = score >= 80 ? "ok" : score >= 50 ? "warn" : "err";
  const tip = issues.length ? issues.map((k) => t(k)).join(" · ") : t("health.allGood");
  return (
    <span className="health-badge" data-tone={tone} data-tip={tip} aria-label={`${t("health.label", { score })}. ${tip}`}>
      <span className="health-dot" aria-hidden="true" />
      {t("health.label", { score })}
    </span>
  );
}
