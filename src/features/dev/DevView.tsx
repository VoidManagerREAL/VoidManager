import "../stats/stats.css";
import { useState } from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { playTarget } from "../../app/navigation";
import { fmtNum, t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Segmented } from "../../ui/controls";
import { Input } from "../../ui/Field";
import { toast, toastError } from "../../ui/Toast";
import { DEVEX_MIN, devex, earned, joinLinks, priceFor, type Rate } from "./robux";

const usd = (n: number) => fmtNum(n, { style: "currency", currency: "USD" });
const digits = (v: string) => v.replace(/\D/g, "").slice(0, 12);

/** Dev: tools for Roblox developers. */
export function DevView() {
  return (
    <main className="scroll flex-1 min-w-0 page">
      <div className="stats-page">
        <header>
          <h1 className="page-title">{t("app.nav.dev")}</h1>
          <p className="page-sub">{t("dev.hint")}</p>
        </header>
        <RobuxCalculator />
        <LinkMaker />
      </div>
    </main>
  );
}

/** Robux to dollars at DevEx, and what a sale earns after the marketplace's 30%. */
function RobuxCalculator() {
  const [robux, setRobux] = useState("30000");
  const [rate, setRate] = useState<Rate>("standard");
  const [price, setPrice] = useState("100");
  const n = Number(robux || 0);
  const p = Number(price || 0);
  return (
    <section className="panel stats-section" aria-labelledby="dev-robux">
      <div className="flex flex-col gap-0.5">
        <h2 id="dev-robux" className="section-title">{t("dev.robux")}</h2>
        <p className="text-[13px] text-fg-2">{t("dev.robuxHint")}</p>
      </div>
      <div className="flex items-end gap-4 flex-wrap">
        <label className="flex flex-col gap-1 text-[13px]">
          {t("dev.earned")}
          <Input inputMode="numeric" value={robux} className="w-40" onChange={(e) => setRobux(digits(e.target.value))} />
        </label>
        <Segmented
          label={t("dev.rate")}
          value={rate}
          options={[
            { value: "standard", label: t("dev.rate.standard") },
            { value: "us18", label: t("dev.rate.us18") },
            { value: "legacy", label: t("dev.rate.legacy") },
          ]}
          onChange={setRate}
        />
        <div className="flex flex-col">
          <span className="text-[28px] font-semibold tabular-nums leading-none">{usd(devex(n, rate))}</span>
          <span className={`text-xs ${n > 0 && n < DEVEX_MIN ? "text-attention" : "text-fg-2"}`}>
            {n > 0 && n < DEVEX_MIN ? t("dev.belowMin", { min: fmtNum(DEVEX_MIN) }) : t("dev.perRobux", { rate: devexRate(rate) })}
          </span>
        </div>
      </div>
      <div className="flex items-end gap-4 flex-wrap">
        <label className="flex flex-col gap-1 text-[13px]">
          {t("dev.price")}
          <Input inputMode="numeric" value={price} className="w-40" onChange={(e) => setPrice(digits(e.target.value))} />
        </label>
        <p className="text-[13px]">
          {t("dev.youEarn", { robux: fmtNum(earned(p)), usd: usd(devex(earned(p), rate)) })}
          <br />
          <span className="text-fg-2">{t("dev.toEarn", { robux: fmtNum(p), price: fmtNum(priceFor(p)) })}</span>
        </p>
      </div>
    </section>
  );
}

const devexRate = (r: Rate) => ({ standard: "$0.0038", us18: "$0.0054", legacy: "$0.0035" })[r];

/** Join links for testing a place: Roblox's web and app links, with launch data or one server. */
function LinkMaker() {
  const [place, setPlace] = useState("");
  const [data, setData] = useState("");
  const [job, setJob] = useState("");
  const placeId = Number(/(\d{3,15})/.exec(place)?.[1] ?? 0);
  const jobId = /^[0-9a-f-]{36}$/i.test(job.trim()) ? job.trim() : "";
  const links = placeId ? joinLinks(placeId, data, jobId) : null;
  const copy = (v: string) => writeText(v).then(() => toast(t("dev.copied"), "ok"), toastError);
  return (
    <section className="panel stats-section" aria-labelledby="dev-links">
      <div className="flex flex-col gap-0.5">
        <h2 id="dev-links" className="section-title">{t("dev.links")}</h2>
        <p className="text-[13px] text-fg-2">{t("dev.linksHint")}</p>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <label className="flex flex-col gap-1 text-[13px]">
          {t("dev.place")}
          <Input value={place} placeholder="https://www.roblox.com/games/…" maxLength={300} onChange={(e) => setPlace(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          {t("dev.launchData")}
          <Input value={data} maxLength={200} disabled={!!jobId} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">
          {t("dev.jobId")}
          <Input value={job} maxLength={36} placeholder="00000000-0000-0000-0000-000000000000" onChange={(e) => setJob(e.target.value)} />
        </label>
      </div>
      {links && (
        <div className="flex flex-col gap-2">
          {links.web && <LinkRow label={t("dev.webLink")} value={links.web} onCopy={copy} />}
          <LinkRow label={t("dev.appLink")} value={links.app} onCopy={copy} />
          <div>
            <Button size="sm" icon="play" onClick={() => playTarget(jobId ? { kind: "server", placeId, jobId } : { kind: "place", placeId, launchData: data || null })}>
              {t("dev.openInPlay")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function LinkRow({ label, value, onCopy }: { label: string; value: string; onCopy: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="auto-label flex-none w-28">{label}</span>
      <code className="flex-1 min-w-0 truncate text-xs bg-surface-2 rounded-md px-2 py-1.5" title={value}>{value}</code>
      <Button size="sm" icon="copy" onClick={() => onCopy(value)}>{t("dev.copy")}</Button>
    </div>
  );
}
