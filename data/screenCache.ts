import { useCallback, useSyncExternalStore, type SetStateAction } from "react";
import { useAuth } from "./AuthContext";
import { currentAccount, onAccount, StoredMap, read } from "./device";

// A screen can mount before session restoration or before its first warm read.
// Subscribe by account and route so those rows appear without a second visit.
const snapshots = new StoredMap<unknown[]>("screen:");
const missing = new Set<string>();
const subscribers = new Map<string, Set<() => void>>();
function refresh(key: string) {
  subscribers.get(key)?.forEach((fn) => fn());
}
onAccount(() => {
  missing.clear();
  subscribers.forEach((_, key) => refresh(key));
});

export function warmRows(uid: string, name: string, rows: unknown[]) {
  if (!uid || currentAccount() !== uid || !Array.isArray(rows)) return;
  const key = uid + ":" + name;
  // A foreground read or optimistic edit always wins over background work.
  if (snapshots.has(key)) return;
  missing.delete(key);
  snapshots.set(key, rows);
  refresh(key);
}

export function useCachedRows<T>(name: string) {
  const uid = useAuth().session?.user.id;
  const key = uid ? uid + ":" + name : "";
  const subscribe = useCallback(
    (fn: () => void) => {
      const group = subscribers.get(key) ?? new Set<() => void>();
      subscribers.set(key, group);
      group.add(fn);
      return () => {
        group.delete(fn);
        if (!group.size) subscribers.delete(key);
      };
    },
    [key],
  );
  const get = useCallback(() => {
    if (!uid || uid !== currentAccount() || missing.has(key)) return;
    const value = snapshots.get(key) as T[] | undefined;
    if (!value) missing.add(key);
    return value;
  }, [key, uid]);
  const rows = useSyncExternalStore(subscribe, get, get);
  const write = useCallback(
    (action: SetStateAction<T[]>) => {
      if (!uid || currentAccount() !== uid) return;
      const next = typeof action === "function" ? action(get() ?? []) : action;
      if (get() === next) return;
      missing.delete(key);
      snapshots.set(key, next);
      refresh(key);
    },
    [get, key, uid],
  );
  return [rows ?? [], write, !!rows, uid] as const;
}

export function cachedActivity(uid:string,id:string) {
  if (!uid || currentAccount() !== uid) return;
  const entry=read<[string,string][]>("chat-alert-routes")?.find(([notice])=>notice===id);
  if(entry)return {id,recipient_id:uid,type:"message",entity_type:"conversation",entity_id:entry[1],is_read:false};
  const rows = snapshots.get(uid + ":activity-v2") as import("./alerts").Notice[] | undefined;
  return rows?.find(row => row.id === id && row.recipient_id === uid && row.type !== "message");
}
