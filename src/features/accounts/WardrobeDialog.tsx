import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type AccountSummary } from "../../api";
import { t } from "../../i18n";
import { Button, IconButton } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Input } from "../../ui/Field";
import { toast, toastError } from "../../ui/Toast";
import { accountName, ago } from "./shared";

/** One account's wardrobe: save what it wears now, and put any saved outfit on it. Outfits are
 * shared by every account; items it doesn't own are left off. */
export function WardrobeDialog({ of, onClose }: { of: AccountSummary | null; onClose: () => void }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["wardrobe"], queryFn: api.wardrobeList, enabled: of !== null }).data ?? [];
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["wardrobe"] });
  const save = async () => {
    if (!of || !name.trim()) return;
    setBusy("save");
    try {
      await api.wardrobeSave(of.id, name);
      setName("");
      await refresh();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };
  const wear = async (id: string) => {
    if (!of) return;
    setBusy(id);
    try {
      const [r] = await api.wardrobeWear(id, [of.id]);
      if (r?.error) toast(r.error, "error");
      else toast(r?.missing ? t("outfit.doneMissing", { count: r.missing, n: r.missing }) : t("wardrobe.worn", { name: accountName(of) }));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open={of !== null} onClose={onClose} title={of ? t("wardrobe.title", { name: accountName(of) }) : ""} width={500}>
      <div className="dlg-body flex flex-col gap-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Input value={name} maxLength={40} placeholder={t("wardrobe.namePlaceholder")} aria-label={t("wardrobe.name")} onChange={(e) => setName(e.target.value)} className="flex-1" />
          <Button type="submit" icon="plus" busy={busy === "save"} disabled={!name.trim() || busy !== null}>
            {t("wardrobe.save")}
          </Button>
        </form>
        {list.length === 0 ? (
          <p className="text-fg-3 text-[13px]">{t("wardrobe.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1 max-h-[50vh] overflow-y-auto">
            {list.map((w) => (
              <li key={w.id} className="flex items-center gap-3 py-1.5 px-2 rounded-lg hover:bg-[var(--bg-2)]">
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-medium truncate">{w.name}</span>
                  <span className="meta truncate">{t("wardrobe.from", { name: w.from, count: w.items, n: w.items })} · {ago(w.savedAt)}</span>
                </div>
                <Button size="sm" busy={busy === w.id} disabled={busy !== null} onClick={() => void wear(w.id)}>
                  {t("wardrobe.wear")}
                </Button>
                <IconButton icon="trash" size="sm" label={t("wardrobe.delete", { name: w.name })} onClick={() => void api.wardrobeDelete(w.id).then(refresh, toastError)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="dlg-foot">
        <Button onClick={onClose}>{t("common.close")}</Button>
      </div>
    </Dialog>
  );
}
