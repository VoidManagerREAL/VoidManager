// VoidManager's self-test: what it needs to work well on this PC, each with its fix. Pure.
export type Check = { id: string; ok: boolean; /** Not broken, but worth doing. */ soft?: boolean; fix?: "launching" | "security" | "data" | "accounts" | "multi" | "roblox" };
export type Facts = {
  robloxPath: string | null;
  robloxOutdated: boolean;
  multiActive: boolean;
  multiBlocked: number;
  vaultMode: "master" | "dpapi";
  hasRecovery: boolean;
  signInWatch: boolean;
  autoBackupDays: number;
  signedOut: number;
  webview: number | null;
};

/** The checks, problems first. */
export function selfTest(f: Facts): Check[] {
  const list: Check[] = [
    { id: "roblox", ok: !!f.robloxPath, fix: "roblox" },
    { id: "robloxVersion", ok: !f.robloxOutdated, soft: true, fix: "roblox" },
    { id: "multi", ok: f.multiActive && f.multiBlocked === 0, fix: "multi" },
    ...(f.webview === null ? [] : [{ id: "webview", ok: f.webview >= 110, soft: true }]),
    { id: "signedOut", ok: f.signedOut === 0, fix: "accounts" },
    { id: "recovery", ok: f.vaultMode !== "master" || f.hasRecovery, fix: "security" },
    { id: "watch", ok: f.signInWatch, soft: true, fix: "security" },
    { id: "backups", ok: f.autoBackupDays > 0, soft: true, fix: "data" },
  ];
  const rank = (c: Check) => (c.ok ? 2 : c.soft ? 1 : 0);
  return list.sort((a, b) => rank(a) - rank(b));
}

/** WebView2's major version from the user agent ("… Edg/131.0.2903.70"); null if it doesn't say. */
export function webviewVersion(ua: string): number | null {
  const m = /Edg\/(\d+)/.exec(ua);
  return m ? Number(m[1]) : null;
}
