import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { api, type Favourite, type LaunchTarget } from "../../api";
import type { FavouriteOptions } from "../../bindings/FavouriteOptions";
import { t } from "../../i18n";
import { fromCode, toCode } from "../../ui/shareCode";
import { toast, toastError } from "../../ui/Toast";

const PREFIX = "VoidManager-FAV:";
type Shared = { v: 1; name: string; target: LaunchTarget; options?: FavouriteOptions };

/** A favourite can be shared when its target holds no private server's code or link. */
export const shareable = (f: Favourite) => !["privateLink", "privateAccess", "shareLink"].includes(f.target.kind);

/** Copies a favourite as a code (its name, game and options; never accounts or private links). */
export function copyFavCode(f: Favourite) {
  const code = toCode(PREFIX, JSON.stringify({ v: 1, name: f.name, target: f.target, options: f.options } satisfies Shared));
  writeText(code).then(() => toast(t("favCode.copied")), toastError);
}

/** The favourite in a pasted code, or null when the text isn't one (pure but for parsing). */
export function readFavCode(text: string): Shared | null {
  const json = fromCode(PREFIX, text);
  if (!json) return null;
  try {
    const v = JSON.parse(json) as Shared;
    const ok = v?.v === 1 && typeof v.name === "string" && v.name.trim() && typeof v.target?.kind === "string";
    return ok && !["privateLink", "privateAccess", "shareLink"].includes(v.target.kind) ? { ...v, name: v.name.trim().slice(0, 60) } : null;
  } catch {
    return null;
  }
}

/** Saves a shared favourite here, with no accounts picked yet. */
export async function addFavFromCode(s: Shared) {
  try {
    await api.favouriteSave({ name: s.name, target: s.target, accountIds: [], inTray: false, options: s.options });
    toast(t("favCode.added", { name: s.name }));
  } catch (e) {
    toastError(e);
  }
}
