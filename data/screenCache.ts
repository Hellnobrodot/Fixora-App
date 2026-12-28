import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SetStateAction,
} from "react";
import { useAuth } from "./AuthContext";
import { supabase } from "../supabase";

// Keep the most recent successful screen in memory only. Never carry a snapshot
// across sign-out, and never use these values to calculate a charge.
const snapshots = new Map<string, unknown[]>();
supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") snapshots.clear();
});
export function useCachedRows<T>(name: string) {
  const uid = useAuth().session?.user.id;
  const key = uid ? uid + ":" + name : "";
  const live = useRef(key);
  live.current = key;
  const [state, set] = useState(() => ({
    key,
    rows: snapshots.get(key) as T[] | undefined,
  }));
  const write = useCallback(
    (action: SetStateAction<T[]>) => {
      if (!key || live.current !== key) return;
      set((prev) => {
        const rows =
          typeof action === "function"
            ? action(prev.key === key ? prev.rows || [] : [])
            : action;
        return { key, rows };
      });
    },
    [key],
  );
  useEffect(() => {
    if (key && state.key === key && state.rows) snapshots.set(key, state.rows);
  }, [key, state]);
  const rows = state.key === key ? state.rows : undefined;
  return [rows || [], write, !!rows, uid] as const;
}
