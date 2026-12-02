import { api } from "../../api";
import type { WindowLayout } from "../../bindings/WindowLayout";
import { useSetSettings, useSettings } from "../../data";
import { t } from "../../i18n";
import { Button } from "../../ui/Button";
import { Segmented, Switch } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import { toastError } from "../../ui/Toast";

/** A small picture of each layout, for the picker. */
function LayoutGlyph({ layout }: { layout: WindowLayout }) {
  const cells: [number, number, number, number][] =
    layout === "fit"
      ? [[0, 0, 11, 7], [12, 0, 11, 7], [0, 8, 11, 7], [12, 8, 11, 7]]
      : layout === "tiny"
        ? [[0, 0, 7, 4], [8, 0, 7, 4], [16, 0, 7, 4], [0, 5, 7, 4], [8, 5, 7, 4]]
        : layout === "main"
          ? [[0, 0, 17, 15], [18, 0, 5, 4.5], [18, 5.25, 5, 4.5], [18, 10.5, 5, 4.5]]
          : [];
  return (
    <svg viewBox="0 0 23 15" width="30" height="20" aria-hidden="true" className="mb-glyph">
      {cells.length ? cells.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="1.2" />) : <rect x="0.5" y="0.5" width="22" height="14" rx="2" className="mb-glyph-off" />}
    </svg>
  );
}

/** Multibox: how VoidManager tiles the clients on its screen, right where the clients are watched. */
export function MultiboxCard({ count }: { count: number }) {
  const s = useSettings().data;
  const set = useSetSettings();
  if (!s) return null;
  const layout = s.windowLayout;
  const save = (patch: Parameters<typeof set.mutateAsync>[0]) => set.mutateAsync(patch).catch(toastError);
  return (
    <section className="panel mb-card" aria-labelledby="mb-title">
      <div className="flex items-center gap-3">
        <span className="mb-icon" aria-hidden="true">
          <Icon name="grid" size={18} />
        </span>
        <div className="flex flex-col min-w-0 flex-1">
          <h2 id="mb-title" className="watch-title">{t("live.multibox")}</h2>
          <span className="text-[13px] text-fg-2">{layout === "off" ? t("live.multiboxOff") : t("live.multiboxOn")}</span>
        </div>
        {layout !== "off" && count > 0 && (
          <Button size="md" icon="grid" onClick={() => void api.instancesTile(false).catch(toastError)}>
            {t("live.tile")}
          </Button>
        )}
      </div>
      <Segmented
        label={t("launch.layout")}
        value={layout}
        options={(["off", "fit", "tiny", "main"] as const).map((v) => ({
          value: v,
          label: (
            <span className="mb-option">
              <LayoutGlyph layout={v} />
              {t(v === "off" ? "launch.layoutOff" : v === "fit" ? "launch.layoutFit" : v === "tiny" ? "launch.layoutTiny" : "launch.layoutMain")}
            </span>
          ),
        }))}
        onChange={(windowLayout) =>
          void save({ windowLayout }).then(() => {
            if (count > 0 && windowLayout !== "off") void api.instancesTile(false).catch(() => {});
          })
        }
      />
      <div className="mb-focus">
        <span className="text-[12px] text-fg-3">{t("live.focusTitle")}</span>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {(
            [
              ["soundFollowsFocus", "live.soundFollows", "live.soundFollowsHint"],
              ["hoverFocus", "live.hoverFocus", "live.hoverFocusHint"],
              ["colorFrames", "live.colorFrames", "live.colorFramesHint"],
            ] as const
          ).map(([key, label, hint]) => (
            <label key={key} className="flex items-center gap-2 text-[13px]" title={t(hint)}>
              <Switch label={t(label)} checked={s[key]} onChange={(on) => void save({ [key]: on })} />
              {t(label)}
            </label>
          ))}
        </div>
        <Segmented
          label={t("live.fade")}
          value={String(s.fadeBackground)}
          options={["0", "30", "50", "70"].map((v) => ({ value: v, label: v === "0" ? t("live.fadeOff") : `${v}%` }))}
          onChange={(v) => void save({ fadeBackground: Number(v) })}
        />
      </div>
      {layout !== "off" && (
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-[13px]">
            <Switch label={t("settings.tileBorderless")} checked={s.tileBorderless} onChange={(tileBorderless) => void save({ tileBorderless })} />
            {t("settings.tileBorderless")}
          </label>
          <label className="flex items-center gap-2 text-[13px]">
            <Switch label={t("settings.tileKeys")} checked={s.tileKeys} onChange={(tileKeys) => void save({ tileKeys })} />
            {t("settings.tileKeys")}
          </label>
        </div>
      )}
    </section>
  );
}
