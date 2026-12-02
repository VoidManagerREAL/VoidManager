import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { api, type VaultMode } from "../api";
import { useOnline, useSettings } from "../data";
import { fmtNum, t } from "../i18n";
import { DISCORD_INVITE, DONATE_URL, HAS_EXTRAS } from "../brand";
import { Icon, Logo } from "../ui/Icon";
import { MenuItem, MenuSeparator, Popover, useAnchor } from "../ui/Popover";
import { toast, toastError } from "../ui/Toast";
import { KillAllButton } from "./KillAll";
import { requestNavigation } from "./navigation";

/** Donate, when this build has somewhere to send it (`VOIDMANAGER_DONATE_URL`). */
function DonateButton() {
  if (!DONATE_URL) return null;
  return (
    <button type="button" className="wc title-donate" onClick={() => openUrl(DONATE_URL).catch(toastError)}>
      <Icon name="heart" size={15} />
      {t("donate.button")}
    </button>
  );
}

/** The logo and name, as the app's own menu: the vault's state, the command palette, the community,
 * Donate, and the keys that used to sit in the sidebar's foot. While locked, only what needs no
 * vault. Beside it, how many use VoidManager now while that's on, then Discord and Donate, each one click
 * away (each only when this build has an address for it, `brand.ts`). */
export function AppMenu({ unlocked, vaultMode, onRefresh, onHallOfFame, onPalette }: {
  unlocked: boolean;
  vaultMode?: VaultMode;
  onRefresh: () => void;
  onHallOfFame: () => void;
  onPalette?: () => void;
}) {
  const anchor = useAnchor();
  const [open, setOpen] = useState(false);
  const counting = useSettings().data?.onlineCount ?? false;
  const online = useOnline(counting).data;
  // The cache outlives a switch turned off; the setting decides.
  const n = counting ? online?.online ?? null : null;
  const playing = n === null ? null : online?.playing ?? null;
  const compact = (v: number) => fmtNum(v, { notation: "compact", maximumFractionDigits: 1 });
  const counts = [n !== null && t("app.onlineNow", { count: n }), playing !== null && t("app.playingNow", { count: playing })].filter(Boolean).join(" · ");
  const id = "app-menu";
  return (
    <>
      <button type="button" className="app-menu-btn" popoverTarget={id} style={anchor.style} aria-label="VoidManager" aria-haspopup="menu" aria-expanded={open}>
        <Logo />
        <span className="wordmark"><span className="wordmark-accent">Void</span>Manager</span>
        <Icon name="chevron" size={12} className="app-menu-chevron" />
      </button>
      {/* VoidManager's own counts, beside its logo and apart from Discord, so they don't read as Discord's. */}
      {n !== null && (
        <>
          <span className="online-count" role="img" aria-label={counts} data-tip={counts}>
            <span className="online-dot" />
            {compact(n)}
            {playing !== null && (
              <>
                <Icon name="play" size={10} className="online-playing" />
                {compact(playing)}
              </>
            )}
          </span>
          <span className="title-sep online-count-sep" aria-hidden="true" />
        </>
      )}
      {DISCORD_INVITE && (
        <button type="button" className="wc" aria-label={t("app.joinDiscord")} data-tip={t("app.joinDiscord")} onClick={() => openUrl(DISCORD_INVITE).catch(toastError)}>
          <Icon name="discord" size={16} />
        </button>
      )}
      <DonateButton />
      <Popover id={id} anchor={anchor.name} placement="below-start" role="menu" label="VoidManager" onToggle={setOpen} className="w-[260px]">
        <div className="flex items-center gap-2 px-2.5 pt-1.5 pb-2 text-[13px] text-fg-3" title={!unlocked ? t("vault.title") : vaultMode === "master" ? t("app.vaultUnlockedMaster") : t("app.vaultUnlockedDpapi")}>
          <Icon name="lock" size={14} />
          {t("app.encrypted")}
        </div>
        <MenuSeparator />
        {unlocked && (
          <MenuItem icon="refresh" kbd="F5" onSelect={onRefresh}>
            {t("ui.refresh")}
          </MenuItem>
        )}
        {unlocked && (
          <MenuItem icon="keyboard" onSelect={() => requestNavigation("settings", "shortcuts")}>
            {t("settings.section.shortcuts")}
          </MenuItem>
        )}
        {unlocked && onPalette && (
          <MenuItem icon="search" kbd="Ctrl+K" onSelect={onPalette}>
            {t("palette.open")}
          </MenuItem>
        )}
        {DISCORD_INVITE && (
          <MenuItem icon="chat" onSelect={() => openUrl(DISCORD_INVITE).catch(toastError)}>
            {t("app.joinDiscord")}
          </MenuItem>
        )}
        {DISCORD_INVITE && unlocked && (
          <MenuItem icon="info" onSelect={getHelp}>
            {t("app.getHelp")}
          </MenuItem>
        )}
        {HAS_EXTRAS && (
          <MenuItem icon="trophy" onSelect={onHallOfFame}>
            {t("hallOfFame.button")}
          </MenuItem>
        )}
        {DONATE_URL && (
          <MenuItem icon="heart" onSelect={() => openUrl(DONATE_URL).catch(toastError)}>
            {t("donate.button")}
          </MenuItem>
        )}
        {unlocked && (
          <>
            <MenuSeparator />
            <div className="p-1" role="none">
              <KillAllButton role="menuitem" />
            </div>
          </>
        )}
      </Popover>
    </>
  );
}

/** Get help: copies the diagnostics report (no cookies or secrets in it) and opens VoidManager's
 * Discord, where it can be pasted into a help post. */
function getHelp() {
  api
    .diagnosticsText()
    .then(writeText)
    .then(() => {
      toast(t("app.getHelpCopied"));
      return openUrl(DISCORD_INVITE);
    })
    .catch(toastError);
}
