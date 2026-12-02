// Typed wrappers for every Tauri command and event. Types come from src/bindings (ts-rs).
import { invoke as rawInvoke, type InvokeArgs } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AccountInfo } from "./bindings/AccountInfo";
import type { ClickerState } from "./bindings/ClickerState";
import type { Browser } from "./bindings/Browser";
import type { Browsers } from "./bindings/Browsers";
import type { SignUpFill } from "./bindings/SignUpFill";
import type { OutfitResult } from "./bindings/OutfitResult";
import type { WardrobeItem } from "./bindings/WardrobeItem";
import type { PassOwners } from "./bindings/PassOwners";
import type { BrowseNav } from "./bindings/BrowseNav";
import type { GameSort } from "./bindings/GameSort";
import type { GameStats } from "./bindings/GameStats";
import type { AccountValue } from "./bindings/AccountValue";
import type { PlaytimeRow } from "./bindings/PlaytimeRow";
import type { PaneRect } from "./bindings/PaneRect";
import type { ThumbPlace } from "./bindings/ThumbPlace";
import type { AccountPatch } from "./bindings/AccountPatch";
import type { AccountPresence } from "./bindings/AccountPresence";
import type { UserWhere } from "./bindings/UserWhere";
import type { TrimAll } from "./bindings/TrimAll";
import type { ItemOwners } from "./bindings/ItemOwners";
import type { GroupFunds } from "./bindings/GroupFunds";
import type { AccountSummary } from "./bindings/AccountSummary";
import type { AppUpdate } from "./bindings/AppUpdate";
import type { BandwidthStatus } from "./bindings/BandwidthStatus";
import type { BulkProgress } from "./bindings/BulkProgress";
import type { BulkRequest } from "./bindings/BulkRequest";
import type { ClientMetrics } from "./bindings/ClientMetrics";
import type { SystemUsage } from "./bindings/SystemUsage";
import type { Profile } from "./bindings/Profile";
import type { Benchmark } from "./bindings/Benchmark";
import type { Specs } from "./bindings/Specs";
import type { ServerVisit } from "./bindings/ServerVisit";
import type { PlayedServer } from "./bindings/PlayedServer";
import type { ConflictPolicy } from "./bindings/ConflictPolicy";
import type { Crash } from "./bindings/Crash";
import type { AuditEntry } from "./bindings/AuditEntry";
import type { AutoBackupStatus } from "./bindings/AutoBackupStatus";
import type { WealthDay } from "./bindings/WealthDay";
import type { PushStatus } from "./bindings/PushStatus";
import type { AccountGroups } from "./bindings/AccountGroups";
import type { FriendLink } from "./bindings/FriendLink";
import type { BadgeMatrix } from "./bindings/BadgeMatrix";
import type { FriendRequest } from "./bindings/FriendRequest";
import type { DataDir } from "./bindings/DataDir";
import type { DiscordStatus } from "./bindings/DiscordStatus";
import type { ErrorPayload } from "./bindings/ErrorPayload";
import type { Favourite } from "./bindings/Favourite";
import type { FavouriteInput } from "./bindings/FavouriteInput";
import type { GameInfo } from "./bindings/GameInfo";
import type { Group } from "./bindings/Group";
import type { GroupInput } from "./bindings/GroupInput";
import type { Headshot } from "./bindings/Headshot";
import type { ImportReport } from "./bindings/ImportReport";
import type { FriendReport } from "./bindings/FriendReport";
import type { CookieExport } from "./bindings/CookieExport";
import type { InstallProgress } from "./bindings/InstallProgress";
import type { Instance } from "./bindings/Instance";
import type { JoinCandidate } from "./bindings/JoinCandidate";
import type { LaunchInfo } from "./bindings/LaunchInfo";
import type { LaunchTarget } from "./bindings/LaunchTarget";
import type { Limits } from "./bindings/Limits";
import type { LogsCleaned } from "./bindings/LogsCleaned";
import type { Market } from "./bindings/Market";
import type { ModsList } from "./bindings/ModsList";
import type { ModImported } from "./bindings/ModImported";
import type { MultiInstanceStatus } from "./bindings/MultiInstanceStatus";
import type { Notice } from "./bindings/Notice";
import type { Online } from "./bindings/Online";
import type { ParsedInput } from "./bindings/ParsedInput";
import type { PrivateServerPage } from "./bindings/PrivateServerPage";
import type { NetworkStatus } from "./bindings/NetworkStatus";
import type { Extras } from "./bindings/Extras";
import type { News } from "./bindings/News";
import type { RobloxClient } from "./bindings/RobloxClient";
import type { RobloxLauncher } from "./bindings/RobloxLauncher";
import type { ServerOrder } from "./bindings/ServerOrder";
import type { ServerPage } from "./bindings/ServerPage";
import type { Settings } from "./bindings/Settings";
import type { SettingsPatch } from "./bindings/SettingsPatch";
import type { PlaytimeDay } from "./bindings/PlaytimeDay";
import type { GameDay } from "./bindings/GameDay";
import type { Rule } from "./bindings/Rule";
import type { RuleWhen } from "./bindings/RuleWhen";
import type { RuleThen } from "./bindings/RuleThen";
import type { LocalApiInfo } from "./bindings/LocalApiInfo";
import type { AccountWatch } from "./bindings/AccountWatch";
import type { WatchRow } from "./bindings/WatchRow";
import type { Rhythm } from "./bindings/Rhythm";
import type { HourCell } from "./bindings/HourCell";
import type { DayPeak } from "./bindings/DayPeak";
import type { RobuxKind } from "./bindings/RobuxKind";
import type { RobuxTotals } from "./bindings/RobuxTotals";
import type { RobuxTransaction } from "./bindings/RobuxTransaction";
import type { UserRef } from "./bindings/UserRef";
import type { VaultMode } from "./bindings/VaultMode";
import type { VaultStatus } from "./bindings/VaultStatus";
import type { RemoteDevice } from "./bindings/RemoteDevice";
import type { RemotePairPending } from "./bindings/RemotePairPending";
import type { RemotePairSession } from "./bindings/RemotePairSession";
import type { RemoteRole } from "./bindings/RemoteRole";
import type { RemoteSettings } from "./bindings/RemoteSettings";
import type { RemoteState } from "./bindings/RemoteState";
import type { RemoteStatus } from "./bindings/RemoteStatus";

export type {
  AccountInfo, AccountPresence, Headshot,
  Favourite, FavouriteInput, JoinCandidate, LaunchInfo, LaunchTarget, ParsedInput, UserRef,
  BandwidthStatus, ClientMetrics, Crash, DiscordStatus, Instance, MultiInstanceStatus, BulkProgress, BulkRequest, ServerOrder, ServerPage, GameInfo, PrivateServerPage, DataDir, LogsCleaned, Notice, RobloxClient, RobloxLauncher,
  AccountPatch, AccountSummary, AppUpdate, AuditEntry, AutoBackupStatus, ConflictPolicy, ErrorPayload, Group, GroupInput,
  ImportReport, InstallProgress, Settings, SettingsPatch, VaultMode, VaultStatus,
  RemoteDevice, RemotePairPending, RemotePairSession, RemoteRole, RemoteSettings, RemoteState, RemoteStatus,
  PlaytimeDay, GameDay, Rule, RuleWhen, RuleThen, LocalApiInfo, AccountWatch, WatchRow, Rhythm, HourCell, DayPeak, PlaytimeRow, PushStatus, WealthDay, AccountGroups, FriendLink, BadgeMatrix, FriendRequest,
};
export type { AccountStatus } from "./bindings/AccountStatus";
export type { Follow } from "./bindings/Follow";
export type { Schedule } from "./bindings/Schedule";
export type { ScheduleAction } from "./bindings/ScheduleAction";
export type { UpdateWatch } from "./bindings/UpdateWatch";
export type { SavedLayout } from "./bindings/SavedLayout";
export type { NewsItem } from "./bindings/NewsItem";
export type { NewsSource } from "./bindings/NewsSource";
export type { Profile } from "./bindings/Profile";
export type { ServerVisit } from "./bindings/ServerVisit";
export type { PlayedServer } from "./bindings/PlayedServer";
export type { AntiAfk } from "./bindings/AntiAfk";
export type { BulkStage } from "./bindings/BulkStage";
export type { Retry } from "./bindings/Retry";
export type { TrimAll } from "./bindings/TrimAll";
export type { Macro } from "./bindings/Macro";
export type { MacroStep } from "./bindings/MacroStep";
export type { Clicker } from "./bindings/Clicker";
export type { ClickButton } from "./bindings/ClickButton";
export type { ClickerState } from "./bindings/ClickerState";
export type { Browser } from "./bindings/Browser";
export type { Browsers } from "./bindings/Browsers";
export type { SignUpFill } from "./bindings/SignUpFill";
export type { SignInEnded } from "./bindings/SignInEnded";
export type { SignInAdded } from "./bindings/SignInAdded";
export type { UserWhere } from "./bindings/UserWhere";
export type { ItemOwners } from "./bindings/ItemOwners";
export type { GroupFunds } from "./bindings/GroupFunds";
export type { CrashKind } from "./bindings/CrashKind";
export type { Density } from "./bindings/Density";
export type { DiscordEvents } from "./bindings/DiscordEvents";
export type { DiscordRpc } from "./bindings/DiscordRpc";
export type { GameServer } from "./bindings/GameServer";
export type { PrivateServer } from "./bindings/PrivateServer";
export type { SameServer } from "./bindings/SameServer";
export type { InstanceState } from "./bindings/InstanceState";
export type { Limits } from "./bindings/Limits";
export type { Presence } from "./bindings/Presence";
export type { PresenceKind } from "./bindings/PresenceKind";
export type { BrowsePage } from "./bindings/BrowsePage";
export type { BrowsePlay } from "./bindings/BrowsePlay";
export type { BrowseBlocked } from "./bindings/BrowseBlocked";
export type { PaneRect, GameStats, AccountValue };
export type { PopularGame } from "./bindings/PopularGame";
export type { GamePass } from "./bindings/GamePass";
export type { GameBadge } from "./bindings/GameBadge";
export type { LimitedItem } from "./bindings/LimitedItem";
export type { RolimonsItem } from "./bindings/RolimonsItem";
import type { PlayerStats } from "./bindings/PlayerStats";
import type { PlayerValue } from "./bindings/PlayerValue";
export type { PlayerStats, PlayerValue };
import type { PageCard } from "./bindings/PageCard";

/** What instance_show does with a client's window (window::Show). */
export type WindowShow = "focus" | "minimize" | "restore";

/** Rejected invokes carry an ErrorPayload; anything else becomes an "internal" one. */
export function asError(e: unknown): ErrorPayload {
  if (e && typeof e === "object" && "kind" in e && "message" in e) return e as ErrorPayload;
  return { kind: "internal", message: String(e) };
}

/** A line into voidmanager.log (the Debug tab), target "ui". Never throws. */
export function debugLog(level: "error" | "warn" | "info" | "debug", message: string) {
  rawInvoke("debug_log", { level, message }).catch(() => {});
}

/** `invoke`, logging rejections Rust didn't make (unknown command, bad arguments, not allowed):
 * Rust logs its own AppErrors. Never logs arguments or results (passwords, cookies, PINs). */
function invoke<T>(cmd: string, args?: InvokeArgs): Promise<T> {
  return rawInvoke<T>(cmd, args).catch((e: unknown) => {
    if (!(e && typeof e === "object" && "kind" in e && "message" in e)) debugLog("error", `invoke ${cmd} failed: ${String(e)}`);
    throw e;
  });
}

/** One `log://log` event (tauri-plugin-log's Webview target): level 1 trace … 5 error. */
type LogRecord = { level: number; message: string };

export const api = {
  vaultStatus: () => invoke<VaultStatus>("vault_status"),
  vaultUnlock: (password: string) => invoke<void>("vault_unlock", { password }),
  vaultLock: () => invoke<void>("vault_lock"),
  vaultSetMode: (mode: VaultMode, currentPassword?: string, newPassword?: string) =>
    invoke<void>("vault_set_mode", { mode, currentPassword, newPassword }),
  /** Sets the new password and unlocks; returns the fresh code, since this one is used up. */
  vaultRecover: (code: string, newPassword: string) => invoke<string>("vault_recover", { code, newPassword }),
  /** A new recovery code; the one before stops working. */
  vaultRecoveryCreate: (currentPassword: string) => invoke<string>("vault_recovery_create", { currentPassword }),
  vaultRecoverySave: (path: string, code: string) => invoke<void>("vault_recovery_save", { path, code }),
  vaultRecoveryCopy: (code: string) => invoke<void>("vault_recovery_copy", { code }),
  appActivity: () => invoke<void>("app_activity"),
  /** The splash reached its grow: resolves once the window has grown into the app. */
  splashDone: () => invoke<void>("splash_done"),

  accountsList: () => invoke<AccountSummary[]>("accounts_list"),
  /** [account id, Robux] as each info panel last read it; nothing is asked of Roblox. */
  accountsRobux: () => invoke<[number, number][]>("accounts_robux"),
  accountAddCookie: (cookie: string) => invoke<AccountSummary>("account_add_cookie", { cookie }),
  /** Every .ROBLOSECURITY in the text, added one by one (slow: each is checked with Roblox). */
  accountsImportCookies: (text: string) => invoke<ImportReport>("accounts_import_cookies", { text }),
  /** Roblox Account Manager's AccountData.json (plain or DPAPI, not password-locked). */
  /** Which of Chrome and Edge are installed. */
  browsersInstalled: () => invoke<Browsers>("browsers_installed"),
  /** Opens Chrome or Edge on Roblox's login; accounts signed in there come with browser-signin://added, the end with browser-signin://ended. */
  browserSignInStart: (browser: Browser, keepGoing: boolean) => invoke<void>("browser_signin_start", { browser, keepGoing }),
  /** Opens Roblox's sign-up page in Chrome or Edge with the birthday, username and password filled in. */
  browserSignUpStart: (browser: Browser, fill: SignUpFill) => invoke<void>("browser_signup_start", { browser, fill }),
  browserSignInStop: () => invoke<void>("browser_signin_stop"),
  accountsImportRam: (path: string) => invoke<ImportReport>("accounts_import_ram", { path }),
  /** Roblox's sign-in window, resolving once the cookie is captured; `fill` goes into its form (a bulk `user:pass` line), never stored. */
  accountAddLogin: (fill?: { username: string; password: string }) => invoke<AccountSummary>("account_add_login", { username: fill?.username, password: fill?.password }),
  /** Closes the open sign-in window: its accountAddLogin fails "cancelled". */
  accountLoginCancel: () => invoke<void>("account_login_cancel"),
  accountUpdate: (id: number, patch: AccountPatch) => invoke<AccountSummary>("account_update", { id, patch }),
  accountsReorder: (ids: number[]) => invoke<void>("accounts_reorder", { ids }),
  accountsRemove: (ids: number[]) => invoke<void>("accounts_remove", { ids }),
  /** Puts back the accounts removed last, within two minutes; how many came back. */
  accountsUndoRemove: () => invoke<number>("accounts_undo_remove"),
  accountsValidate: (ids?: number[]) => invoke<AccountSummary[]>("accounts_validate", { ids }),
  accountsBefriend: (ids: number[]) => invoke<FriendReport>("accounts_befriend", { ids }),
  /** Master mode needs the password; DPAPI mode shows Windows Hello. */
  accountRevealCookie: (id: number, password?: string) => invoke<string>("account_reveal_cookie", { id, password }),
  accountCopyCookie: (id: number, password?: string) => invoke<void>("account_copy_cookie", { id, password }),
  /** `username:cookie` lines in a file in VoidManager's folder, selected in Explorer; all accounts with no ids. */
  accountsExportCookies: (accountIds?: number[], password?: string) => invoke<CookieExport>("accounts_export_cookies", { accountIds, password }),
  cookieExportDelete: () => invoke<number>("cookie_export_delete"),
  cookieExportReveal: () => invoke<void>("cookie_export_reveal"),

  /** Cached for settings.cacheMinutes unless refresh. Parts Roblox didn't answer are null and named in `unavailable`. */
  accountInfo: (id: number, refresh = false) => invoke<AccountInfo>("account_info", { id, refresh }),
  /** The account's limiteds as last counted (null: never); `refresh` counts them now (slow). */
  accountValue: (id: number, refresh = false) => invoke<AccountValue | null>("account_value", { id, refresh }),
  /** Avatar URLs for all accounts (cached 6 h); accounts without one are missing from the list. */
  accountsHeadshots: () => invoke<Headshot[]>("accounts_headshots"),
  /** Presence of these accounts, each asked with its own cookie (accounts without a valid cookie are left out). */
  accountsPresence: (ids: number[]) => invoke<AccountPresence[]>("accounts_presence", { ids }),
  /** Where these users are (up to 50), asked as this account: a server shows only where their privacy lets it. */
  usersPresence: (accountId: number, userIds: number[]) => invoke<UserWhere[]>("users_presence", { accountId, userIds }),

  /** Local, instant: what pasted text points at. */
  targetParse: (input: string) => invoke<ParsedInput>("target_parse", { input }),
  /** Browse › Limiteds: every limited Rolimons lists; null while Rolimons values are off. */
  marketItems: () => invoke<Market | null>("market_items"),
  /** Item pictures (asset id, image URL), at most 200 ids a call. */
  assetThumbnails: (ids: number[]) => invoke<[number, string][]>("asset_thumbnails", { ids }),
  /** Every mod (top first) and how the last launch with mods on went. */
  modsList: () => invoke<ModsList>("mods_list"),
  /** Imports the zip at `path` as a new mod, on and at the top. */
  modsImport: (path: string) => invoke<ModImported>("mods_import", { path }),
  modsExport: (id: string, path: string) => invoke<void>("mods_export", { id, path }),
  modsExportName: (id: string) => invoke<string>("mods_export_name", { id }),
  modsRemove: (id: string) => invoke<void>("mods_remove", { id }),
  modsSetOn: (id: string, on: boolean) => invoke<void>("mods_set_on", { id, on }),
  /** The new order, top first: the top mod wins a file two mods change. */
  modsReorder: (ids: string[]) => invoke<void>("mods_reorder", { ids }),
  /** The game or server of the `voidmanager://` link VoidManager was last opened with, once. */
  takePendingLink: () => invoke<LaunchTarget | null>("take_pending_link"),
  /** A Roblox username (current or previous) to its user. */
  userLookup: (name: string) => invoke<UserRef>("user_lookup", { name }),
  /** Starts the Roblox client as this account. `fpsCap`: this launch's own, instead of the account's and the default; 0 or none: those. */
  launch: (accountId: number, target: LaunchTarget, fpsCap?: number | null) =>
    invoke<LaunchInfo>("launch", { accountId, target, fpsCap: fpsCap || null }),
  favouritesList: () => invoke<Favourite[]>("favourites_list"),
  favouriteSave: (input: FavouriteInput) => invoke<Favourite>("favourite_save", { input }),
  favouriteRemove: (id: number) => invoke<void>("favourite_remove", { id }),
  favouritesReorder: (ids: number[]) => invoke<void>("favourites_reorder", { ids }),
  /** Friends online plus the other stored accounts, for "Join user". */
  joinCandidates: (accountId: number) => invoke<JoinCandidate[]>("join_candidates", { accountId }),
  /** Dresses each of `to` like `from` (items they don't own are left off). */
  gamePassOwners: (passes: number[], accounts: number[]) => invoke<PassOwners[]>("game_pass_owners", { passes, accounts }),
  wardrobeList: () => invoke<WardrobeItem[]>("wardrobe_list"),
  wardrobeSave: (accountId: number, name: string) => invoke<WardrobeItem>("wardrobe_save", { accountId, name }),
  wardrobeWear: (id: string, to: number[]) => invoke<OutfitResult[]>("wardrobe_wear", { id, to }),
  wardrobeDelete: (id: string) => invoke<null>("wardrobe_delete", { id }),
  outfitCopy: (from: number, to: number[]) => invoke<OutfitResult[]>("outfit_copy", { from, to }),
  /** The friends of every signed-in account together (your own accounts left out). */
  joinCandidatesAll: () => invoke<JoinCandidate[]>("join_candidates_all"),

  instancesList: () => invoke<Instance[]>("instances_list"),
  /** Graceful unless `force`; not counted as an unexpected exit. */
  instanceClose: (id: string, force: boolean) => invoke<void>("instance_close", { id, force }),
  /** Browse: www.roblox.com/`path` as the account, at `rect` (the main window's CSS pixels). */
  browseOpen: (accountId: number, path: string, rect: PaneRect) => invoke<void>("browse_open", { accountId, path, rect }),
  browseBounds: (rect: PaneRect, shown: boolean) => invoke<void>("browse_bounds", { rect, shown }),
  browseNav: (action: BrowseNav) => invoke<void>("browse_nav", { action }),
  browseClose: () => invoke<void>("browse_close"),
  /** Roblox's Charts lists with icons (Browse's Popular; cached). */
  gamesPopular: () => invoke<GameSort[]>("games_popular"),
  /** Every account's time in each place, the most played first. */
  playtimeList: () => invoke<PlaytimeRow[]>("playtime_list"),
  /** Closes a playing account's client and launches it again into `target` (the smallest other
   * server when that is the game it is in). `fpsCap` as `launch`'s; none: the old client's. */
  instanceMove: (id: string, target: LaunchTarget, fpsCap?: number | null) =>
    invoke<LaunchInfo>("instance_move", { id, target, fpsCap: fpsCap || null }),
  /** Graceful, like `instanceClose` without `force`. */
  instancesCloseAll: () => invoke<void>("instances_close_all"),
  instancesClearEnded: () => invoke<void>("instances_clear_ended"),
  /** CPU cap, efficiency mode, trim interval and cores for one running client (they win over adaptive ones). */
  instanceSetLimits: (id: string, limits: Limits) => invoke<void>("instance_set_limits", { id, limits }),
  instancesApplyLimits: (limits: Limits) => invoke<number>("instances_apply_limits", { limits }),
  /** Trims the client: its Memory column before and after, in MB. */
  instanceTrim: (id: string) => invoke<[number, number]>("instance_trim", { id }),
  /** Boost: trims every running client's memory now. */
  instancesTrimAll: () => invoke<TrimAll>("instances_trim_all"),
  /** Macros: start or stop one stored in settings, stop them all, which run now. */
  macroRun: (id: string) => invoke<void>("macro_run", { id }),
  macroStop: (id: string) => invoke<void>("macro_stop", { id }),
  macrosStopAll: () => invoke<void>("macros_stop_all"),
  macrosRunning: () => invoke<string[]>("macros_running"),
  /** Starts noting what's pressed and clicked in the clients (F8 or `macroRecordStop` ends it); the steps come with recorder://done. */
  macroRecordStart: () => invoke<void>("macro_record_start"),
  macroRecordStop: () => invoke<void>("macro_record_stop"),
  /** Starts the auto clicker with the stored settings; clicker://changed follows it. */
  clickerStart: () => invoke<void>("clicker_start"),
  clickerStop: () => invoke<void>("clicker_stop"),
  clickerState: () => invoke<ClickerState>("clicker_state"),
  instancesScreenshot: (ids: string[]) => invoke<number>("instances_screenshot", { ids }),
  robloxCacheSize: () => invoke<[number, number]>("roblox_cache_size"),
  robloxCacheClean: () => invoke<[number, number]>("roblox_cache_clean"),
  instanceVolume: (id: string) => invoke<[number, boolean] | null>("instance_volume", { id }),
  instanceSetVolume: (id: string, volume: number) => invoke<boolean>("instance_set_volume", { id, volume }),
  /** Moves the client into the window layout's first slot (the big one in Main); false when it wasn't tiled. */
  instanceToMain: (id: string) => invoke<boolean>("instance_to_main", { id }),
  /** Types `text` into each picked client's chat (all when `accounts` is empty), or presses `key` in each. */
  broadcast: (accounts: number[], text: string | null, key: string | null) => invoke<void>("broadcast", { accounts, text, key }),
  /** Picture-in-picture: the client's live picture in a small window that stays on top. */
  pipOpen: (id: string) => invoke<void>("pip_open", { id }),
  /** Opens or closes the mini overlay (every client's name and state, on top); whether it's open now. */
  overlayToggle: () => invoke<boolean>("overlay_toggle"),
  /** Where the pointer is now, in screen pixels. */
  cursorPosition: () => invoke<[number, number] | null>("cursor_position"),
  /** Opts one running client in or out of anti-AFK. */
  instanceSetAntiAfk: (id: string, enabled: boolean) => invoke<void>("instance_set_anti_afk", { id, enabled }),
  /** Takes control of one running client (VoidManager leaves it alone, its window comes to the front) or gives it back. */
  instanceTakeControl: (id: string, on: boolean) => invoke<void>("instance_take_control", { id, on }),
  /** The client's preview at most maxW wide: always a 24-byte header, then RGBA unless its picture number is `known` or it has no picture (`window::Preview::to_bytes`). */
  instanceThumbnail: (id: string, maxW: number, known: number) => invoke<ArrayBuffer>("instance_thumbnail", { id, maxW, known }),
  /** Where live pictures would get Windows' yellow frame: Windows draws each client in `places` over its card, the rest go. */
  instanceThumbs: (places: ThumbPlace[]) => invoke<void>("instance_thumbs", { places }),
  /** Brings the client's window to the front, minimizes or restores it. */
  instanceShow: (id: string, what: WindowShow) => invoke<void>("instance_show", { id, what }),
  /** Minimizes or restores every running client's window. */
  instancesShowAll: (what: Exclude<WindowShow, "focus">) => invoke<void>("instances_show_all", { what }),
  /** Makes the client's window 320×240 (or puts it back); resolves to the client area it got, [w, h]. */
  instanceMicro: (id: string, on: boolean, size?: [number, number]) => invoke<[number, number]>("instance_micro", { id, on, size }),
  /** Lays every running client that isn't hidden or minimized out in a grid on VoidManager's monitor; how many it laid out. */
  instancesTile: (micro: boolean) => invoke<number>("instances_tile", { micro }),
  /** Draws the window layout's spots for launching these accounts (in order) over VoidManager's monitor for a few seconds. */
  layoutPreview: (accountIds: number[], running: string) => invoke<void>("layout_preview", { accountIds, running }),
  /** Takes the layout preview off the screen before its time. */
  layoutPreviewStop: () => invoke<void>("layout_preview_stop"),
  /** CPU, memory and IO of each running client (sampled at most every 2 s). */
  instancesMetrics:() => invoke<ClientMetrics[]>("instances_metrics"),
  /** How busy the whole PC is (sampled at most every 2 s); null if Windows doesn't say. */
  systemUsage: () => invoke<SystemUsage | null>("system_usage"),
  /** Stops trying to bring this client back. */
  instanceStopRelaunch: (id: string) => invoke<void>("instance_stop_relaunch", { id }),
  /** Relaunches waiting to try again do so now. */
  instancesRetryRelaunch: () => invoke<void>("instances_retry_relaunch"),
  /** The Roblox bandwidth limit and whether it is in force now. */
  bandwidthStatus: () => invoke<BandwidthStatus>("bandwidth_status"),
  /** Sets the outbound limit for all Roblox clients (0 removes it); Windows asks for admin rights. */
  bandwidthApply: (kbps: number) => invoke<BandwidthStatus>("bandwidth_apply", { kbps }),
  multiInstanceStatus: () => invoke<MultiInstanceStatus>("multi_instance_status"),
  multiInstanceSet: (enabled: boolean) => invoke<MultiInstanceStatus>("multi_instance_set", { enabled }),
  /** Takes the lock from the running Roblox by closing its singleton event in each client (ask first). */
  multiInstanceTakeOver: () => invoke<MultiInstanceStatus>("multi_instance_take_over"),
  /** Every Roblox client, tracked or not; then takes the multi-instance lock if enabled. */
  robloxCloseAll: () => invoke<MultiInstanceStatus>("roblox_close_all"),
  /** Panic button: cancels the batch, no rejoins or restarts, terminates every Roblox client. */
  panicKill: () => invoke<MultiInstanceStatus>("panic_kill"),
  /** The close question's answers (`events.onCloseAsk`). */
  windowToTray: () => invoke<void>("window_to_tray"),
  appQuit: () => invoke<void>("app_quit"),
  /** Clients that crashed, were disconnected or hung, newest first (the last 200). */
  crashesList: () => invoke<Crash[]>("crashes_list"),
  /** A cleaned report to send when something goes wrong (`diagnostics`). */
  diagnosticsText: () => invoke<string>("diagnostics_text"),
  diagnosticsSave: (path: string) => invoke<void>("diagnostics_save", { path }),
  serverHistory: (accountId: number) => invoke<ServerVisit[]>("server_history", { accountId }),
  /** Every account's servers, newest first, each server once. */
  serverRecent: () => invoke<PlayedServer[]>("server_history_recent"),
  /** Opens that crash's client log in the default app. */
  crashOpenLog: (id: number) => invoke<void>("crash_open_log", { id }),

  /** Whether a Discord webhook is set (and its id's last digits; never the URL). */
  discordGet: () => invoke<DiscordStatus>("discord_get"),
  /** Stores a Discord webhook URL in the vault; null or "" removes it. */
  discordSet: (url: string | null) => invoke<DiscordStatus>("discord_set", { url }),
  /** Posts a test message to the webhook. */
  discordTest: () => invoke<void>("discord_test"),
  /** Posts a picture of every running client to the webhook now; how many were pictured. */
  discordSnapshots: () => invoke<number>("discord_snapshots"),
  /** Whether your VoidManager server answers (health and the phone page). */
  remoteServerCheck: (url: string) => invoke<void>("remote_server_check", { url }),

  /** Starts a batch in the background; progress comes as bulk://progress. Returns its id. */
  bulkLaunch: (request: BulkRequest) => invoke<string>("bulk_launch", { request }),
  bulkCancel: (batchId: string) => invoke<void>("bulk_cancel", { batchId }),
  bulkPause: (batchId: string, paused: boolean) => invoke<void>("bulk_pause", { batchId, paused }),
  bulkReorder: (batchId: string, order: number[]) => invoke<void>("bulk_reorder", { batchId, order }),
  bulkCurrent: () => invoke<BulkProgress | null>("bulk_current"),
  serversList: (placeId: number, order: ServerOrder, excludeFull: boolean, limit: 10 | 25 | 50 | 100, cursor?: string, accountId?: number) =>
    invoke<ServerPage>("servers_list", { placeId, order, excludeFull, limit, cursor, accountId }),
  gameInfo: (placeId: number) => invoke<GameInfo>("game_info", { placeId }),
  gameStats: (universeId: number) => invoke<GameStats>("game_stats", { universeId }),
  /** Shows the profile card on Browse's page (null: takes it away). */
  browseCard: (card: PageCard | null) => invoke<void>("browse_card", { card }),
  /** A Roblox player's profile, asked as `accountId` (the Browse account). */
  playerStats: (accountId: number, userId: number) => invoke<PlayerStats>("player_stats", { accountId, userId }),
  /** A player's limiteds: a recent count kept, else counted now (slow for big inventories). */
  playerValue: (accountId: number, userId: number, refresh = false) => invoke<PlayerValue>("player_value", { accountId, userId, refresh }),
  /** The place a target leads to (universes, share links with the account's cookie). */
  targetPlace: (target: LaunchTarget, accountId?: number) => invoke<number>("target_place", { target, accountId }),
  privateServersList: (placeId: number, accountId: number, cursor?: string) =>
    invoke<PrivateServerPage>("private_servers_list", { placeId, accountId, cursor }),

  robuxTransactions: (accountId: number, kind: RobuxKind) => invoke<RobuxTransaction[]>("robux_transactions", { accountId, kind }),
  robuxTotals: (accountId: number) => invoke<RobuxTotals>("robux_totals", { accountId }),
  playtimeDays: () => invoke<PlaytimeDay[]>("playtime_days"),
  playtimeGameDays: () => invoke<GameDay[]>("playtime_game_days"),
  ruleTest: (id: string) => invoke<void>("rule_test", { id }),
  ruleApproveRun: (id: string) => invoke<boolean>("rule_approve_run", { id }),
  statsRhythm: (days: number) => invoke<Rhythm>("stats_rhythm", { days }),
  accountWatchList: () => invoke<WatchRow[]>("account_watch_list"),
  accountWatchRun: () => invoke<number>("account_watch_run"),
  groupName: (groupId: number) => invoke<string>("group_name", { groupId }),
  localApiInfo: () => invoke<LocalApiInfo>("local_api_info"),
  localApiNewToken: () => invoke<LocalApiInfo>("local_api_new_token"),
  crashesExport: (path: string) => invoke<void>("crashes_export", { path }),
  /** The activity log, newest first (vault open). */
  auditList: () => invoke<AuditEntry[]>("audit_list"),
  /** Each account's Robux and RAP per day, as read (Stats' Robux history). */
  wealthDays: () => invoke<WealthDay[]>("wealth_days"),
  /** Telegram and Pushover alerts: which are set. */
  pushStatus: () => invoke<PushStatus>("push_status"),
  /** kind "telegram": bot token, chat id; "pushover": user key, app token; both "" clears it. */
  pushSet: (kind: "telegram" | "pushover", a: string, b: string) => invoke<PushStatus>("push_set", { kind, a, b }),
  pushTest: (kind: "telegram" | "pushover") => invoke<void>("push_test", { kind }),
  /** Do not disturb: until when outside alerts are held back (null: off). */
  dndGet: () => invoke<number | null>("dnd_get"),
  dndSet: (until: number | null) => invoke<number | null>("dnd_set", { until }),
  powerOnBattery: () => invoke<boolean>("power_on_battery"),
  /** Compare: each account's groups and role (at most 30 accounts). */
  accountsGroups: (ids: number[]) => invoke<AccountGroups[]>("accounts_groups", { ids }),
  /** Compare: which of these accounts are friends or have asked. */
  accountsFriendLinks: (ids: number[]) => invoke<FriendLink[]>("accounts_friend_links", { ids }),
  /** Compare: a game's badges and who has each. */
  accountsBadges: (placeId: number, ids: number[]) => invoke<BadgeMatrix>("accounts_badges", { placeId, ids }),
  /** Which of these accounts own an asset (each with its own cookie). */
  itemOwners: (assetId: number, ids: number[]) => invoke<ItemOwners>("item_owners", { assetId, ids }),
  /** The Robux in groups these accounts own. */
  groupFunds: (ids: number[]) => invoke<GroupFunds[]>("group_funds", { ids }),
  /** The friend-request inbox across these accounts. */
  friendRequests: (ids: number[]) => invoke<FriendRequest[]>("friend_requests", { ids }),
  friendRequestAnswer: (accountId: number, userId: number, accept: boolean) => invoke<void>("friend_request_answer", { accountId, userId, accept }),
  /** The UI's own records in the encrypted database (`useUiStore`). */
  uiStoreGet: (key: string) => invoke<string | null>("ui_store_get", { key }),
  uiStoreSet: (key: string, value: string | null) => invoke<void>("ui_store_set", { key, value }),
  auditExport: (path: string) => invoke<void>("audit_export", { path }),
  autoBackupGet: () => invoke<AutoBackupStatus>("auto_backup_get"),
  /** everyDays 0: off. folder null: the default one. password: a new backup password (first time). */
  autoBackupSet: (everyDays: number, keep: number, folder: string | null, password: string | null, currentPassword?: string) =>
    invoke<AutoBackupStatus>("auto_backup_set", { everyDays, keep, folder, password, currentPassword }),
  /** One now; how many accounts it holds. */
  autoBackupRun: () => invoke<number>("auto_backup_run"),
  autoBackupOpen: () => invoke<void>("auto_backup_open"),
  /** Saves where every client window is as the window layout `name`; how many windows. */
  layoutSave: (name: string) => invoke<number>("layout_save", { name }),
  /** Puts clients back where the window layout `name` has them; how many moved. */
  layoutApply: (name: string) => invoke<number>("layout_apply", { name }),
  /** The accounts list as a CSV (no cookies), at `path` (a .csv the user picked). */
  accountsCsvExport: (path: string, text: string) => invoke<void>("accounts_csv_export", { path, text }),
  /** A test push to an ntfy topic (phone alerts), before it is saved. */
  ntfyTest: (url: string) => invoke<void>("ntfy_test", { url }),
  /** Automation's schedules as a calendar file, at `path` (an .ics the user picked). */
  icsExport: (path: string, text: string) => invoke<void>("ics_export", { path, text }),
  playtimeExport: (path: string) => invoke<void>("playtime_export", { path }),

  groupsList: () => invoke<Group[]>("groups_list"),
  groupSave: (input: GroupInput) => invoke<Group>("group_save", { input }),
  groupRemove: (id: number) => invoke<void>("group_remove", { id }),
  groupClearOverrides: (id: number) => invoke<number>("group_clear_overrides", { id }),

  /** The current performance settings as a profile (JSON text). */
  performanceProfile: (previewFps: number) => invoke<string>("performance_profile", { previewFps }),
  performanceExport: (path: string, previewFps: number) => invoke<void>("performance_export", { path, previewFps }),
  /** A profile file or text, checked; nothing is saved until it goes through settingsSet. */
  performanceRead: (path: string) => invoke<Profile>("performance_read", { path }),
  performanceParse: (text: string) => invoke<Profile>("performance_parse", { text }),
  /** Watches the clients in a game for about 22 s, then what to turn on for `target` clients like them (default: as many). */
  performanceBenchmark: (target?: number) => invoke<Benchmark>("performance_benchmark", { target }),
  /** This PC's specs and about how many clients each preset fits, by specs alone (nothing launched). */
  performanceSpecs: () => invoke<Specs>("performance_specs"),
  /** Every account, group and favourite. Master mode needs the master password (currentPassword); DPAPI mode shows Windows Hello. */
  backupExport: (path: string, password: string, currentPassword?: string) =>
    invoke<number>("backup_export", { path, password, currentPassword }),
  /** `settings`: also restore the backup's settings and Discord webhook over this PC's. */
  backupImport: (path: string, password: string, onConflict: ConflictPolicy, settings: boolean) =>
    invoke<ImportReport>("backup_import", { path, password, onConflict, settings }),

  robloxClient: () => invoke<RobloxClient>("roblox_client"),
  /** Downloads Roblox's installer, checks it is signed by Roblox Corporation, runs it; progress on onRobloxInstall. */
  robloxInstall: () => invoke<RobloxClient>("roblox_install"),
  /** Roblox, the bootstrappers installed and VoidManager: who can open Roblox's links, and who does. */
  robloxLaunchers: () => invoke<RobloxLauncher[]>("roblox_launchers"),
  /** Makes one of `robloxLaunchers` open Roblox's links (VoidManager launches through it); the list again. */
  robloxLauncherSet: (path: string) => invoke<RobloxLauncher[]>("roblox_launcher_set", { path }),
  news: () => invoke<News>("news"),
  /** VoidManager's sponsor and supporters, from voidmanager.example; empty when it can't be read. */
  extras: () => invoke<Extras>("extras"),
  onlinePing: () => invoke<Online | null>("online_ping"),
  /** VoidManager's version and the newer release the last check found (no network). */
  selfUpdateStatus: () => invoke<AppUpdate>("self_update_status"),
  /** Asks GitHub for a newer VoidManager now. */
  selfUpdateCheck: () => invoke<AppUpdate>("self_update_check"),
  /** Downloads the newer VoidManager, checks its signature, runs its installer and quits (the installer starts VoidManager again). */
  selfUpdateInstall: () => invoke<void>("self_update_install"),
  dataDirInfo: () => invoke<DataDir>("data_dir_info"),
  dataDirOpen: () => invoke<void>("data_dir_open"),
  /** Copies the database to `path` and restarts VoidManager to use it (resolves only on failure). */
  dataDirMove: (path: string) => invoke<void>("data_dir_move", { path }),
  /** VoidManager's own log folder (data folder\logs) in Explorer. */
  logsOpen: () => invoke<void>("logs_open"),
  /** The last lines of voidmanager.log, oldest first. */
  debugTail: (lines: number) => invoke<string[]>("debug_tail", { lines }),
  backgroundSet: (path: string) => invoke<void>("background_set", { path }),
  backgroundClear: () => invoke<void>("background_clear"),
  backgroundGet: () => invoke<ArrayBuffer>("background_get"),
  /** The notification centre's notices from earlier runs (JSON the UI wrote; null: none). Locked: fails. */
  noticesLoad: () => invoke<string | null>("notices_load"),
  /** Stores the notices (`historyText`); null forgets them. */
  noticesSave: (history: string | null) => invoke<void>("notices_save", { history }),
  /** Deletes Roblox client logs over a day old or 50 MB, never a running client's. */
  logsClean: () => invoke<LogsCleaned>("logs_clean"),
  browserDataReset: () => invoke<boolean>("browser_data_reset"),
  /** Windows shuts down in `inSecs` or at `atMs` (1 min to 7 days); the deadline (Unix ms). */
  shutdownSchedule: (when: { atMs?: number; inSecs?: number }, closeClients: boolean) =>
    invoke<number | null>("shutdown_schedule", { atMs: when.atMs ?? null, inSecs: when.inSecs ?? null, closeClients }),
  shutdownCancel: () => invoke<number | null>("shutdown_cancel"),
  /** The deadline of the shutdown VoidManager scheduled, or null. */
  shutdownStatus: () => invoke<number | null>("shutdown_status"),

  /** Whether a Public network is connected; app://network sends changes. */
  networkStatus: () => invoke<NetworkStatus>("network_status"),

  settingsGet: () => invoke<Settings>("settings_get"),
  settingsSet: (patch: SettingsPatch) => invoke<Settings>("settings_set", { patch }),

  remoteStatus: () => invoke<RemoteStatus>("remote_status"),
  remotePairStart: () => invoke<RemotePairSession>("remote_pair_start"),
  remotePairCancel: () => invoke<void>("remote_pair_cancel"),
  remotePairApprove: (viewerId: string, approve: boolean, role: RemoteRole, sas: string | null) =>
    invoke<void>("remote_pair_approve", { viewerId, approve, role, sas }),
  remoteDeviceRevoke: (deviceId: string) => invoke<void>("remote_device_revoke", { deviceId }),
  remoteDeviceUpdate: (deviceId: string, label?: string, role?: RemoteRole) =>
    invoke<void>("remote_device_update", { deviceId, label, role }),
  /** Paused: every device is dropped and none connects until resumed, also after a restart. */
  remoteSetPaused: (paused: boolean) => invoke<void>("remote_set_paused", { paused }),
};

export const events = {
  onAccountsChanged: (f: () => void): Promise<UnlistenFn> => listen("accounts://changed", f),
  onVaultLocked: (f: () => void): Promise<UnlistenFn> => listen("vault://locked", f),
  onInstancesChanged: (f: () => void): Promise<UnlistenFn> => listen("instances://changed", f),
  onNotice: (f: (n: Notice) => void): Promise<UnlistenFn> => listen<Notice>("app://notice", (e) => f(e.payload)),
  /** The backend changed a setting by itself (the tray's Anti-AFK tick). */
  onSettingsChanged: (f: () => void): Promise<UnlistenFn> => listen("settings://changed", f),
  /** An automatic backup was written or failed after it was set up. */
  onBackupChanged: (f: () => void): Promise<UnlistenFn> => listen("backup://changed", f),
  /** The tray's Play all again was picked. */
  onPlayAgain: (f: () => void): Promise<UnlistenFn> => listen("app://play-again", f),
  /** The window was closed while VoidManager looks after running clients: ask whether to quit. */
  onCloseAsk: (f: () => void): Promise<UnlistenFn> => listen("app://close-ask", f),
  /** VoidManager was opened with a `voidmanager://` link: `api.takePendingLink` has it. */
  onOpenLink: (f: () => void): Promise<UnlistenFn> => listen("app://open-link", f),
  onLog: (f: (r: LogRecord) => void): Promise<UnlistenFn> => listen<LogRecord>("log://log", (e) => f(e.payload)),
  onBulkProgress: (f: (p: BulkProgress) => void): Promise<UnlistenFn> => listen<BulkProgress>("bulk://progress", (e) => f(e.payload)),
  /** The client or its versions changed (version check at start and every 30 min, an install). */
  onRobloxClient: (f: (c: RobloxClient) => void): Promise<UnlistenFn> => listen<RobloxClient>("roblox://client", (e) => f(e.payload)),
  /** A newer VoidManager is out (checked 10 s after start and every 6 h). */
  onAppUpdate: (f: (u: AppUpdate) => void): Promise<UnlistenFn> => listen<AppUpdate>("app://update", (e) => f(e.payload)),
  onRobloxInstall: (f: (p: InstallProgress) => void): Promise<UnlistenFn> => listen<InstallProgress>("roblox://install", (e) => f(e.payload)),
  /** Joined or left a Public network (checked every 10 s). */
  onNetwork: (f: (n: NetworkStatus) => void): Promise<UnlistenFn> => listen<NetworkStatus>("app://network", (e) => f(e.payload)),
  /** Remote Dashboard connection state, paired devices, or pairing request changed. */
  onRemoteChanged: (f: () => void): Promise<UnlistenFn> => listen("remote://changed", f),
  /** A pairing finished: the device confirmed and is paired, or it left before that. */
  onRemotePairing: (f: (e: { outcome: "paired" | "left" | "expired"; label?: string }) => void): Promise<UnlistenFn> =>
    listen<{ outcome: "paired" | "left" | "expired"; label?: string }>("remote://pairing", (e) => f(e.payload)),
};
