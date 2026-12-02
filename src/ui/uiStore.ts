import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { json } from "./stored";

/**
 * The UI's own records kept in VoidManager's encrypted database (`ui_store_*`), for what can hold secrets
 * (private-server links, notes): never in the webview's storage. `parse` checks what comes back
 * (anything it can't read falls back), so a bad record never breaks a view. Needs the vault open.
 */
export function useUiStore<T>(key: string, parse: (raw: unknown) => T) {
  const qc = useQueryClient();
  const qk = ["uiStore", key] as const;
  const q = useQuery({ queryKey: qk, queryFn: async () => parse(json(await api.uiStoreGet(key))), staleTime: Infinity });
  const save = useMutation({
    mutationFn: async (value: T) => {
      await api.uiStoreSet(key, JSON.stringify(value));
      return value;
    },
    onMutate: (value) => qc.setQueryData(qk, value),
    onError: () => void qc.invalidateQueries({ queryKey: qk }),
  });
  return { value: q.data, loading: q.isPending, error: q.error, save: save.mutateAsync, saving: save.isPending };
}
