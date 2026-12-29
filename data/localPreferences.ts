import { useSyncExternalStore } from "react";
import { read, save, currentAccount, onAccount } from "./device";
const watchers = new Set<() => void>();
function refresh() {
  watchers.forEach((fn) => fn());
}
onAccount(refresh);
const defaults = {
  autoplay: true,
  preview: true,
  wallpaper: "#f6f1e8",
  pattern: true,
  like: true,
  follow: true,
  live: true,
  repost: true,
  reply: true,
  comment: true,
  quiet: false,
};
type Prefs = typeof defaults;
let account = "",
  cache = defaults;
export function preferences() {
  const id = currentAccount();
  if (account !== id) {
    account = id;
    cache = { ...defaults, ...read<Prefs>("local-settings") };
  }
  return cache;
}
export function changePreference<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  if (!currentAccount()) return;
  cache = { ...preferences(), [k]: v };
  save("local-settings", cache);
  refresh();
}
function subscribe(fn: () => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}
export const usePreferences = () =>
  useSyncExternalStore(subscribe, preferences, preferences);
export function allowBanner(type: string, entity?: string) {
  const p = preferences();
  const k = entity === "live" ? "live" : type;
  if (!["like", "follow", "comment", "reply", "repost", "live"].includes(k))
    return true;
  const hour = new Date().getHours();
  if (p.quiet && (hour >= 22 || hour < 7)) return false;
  return p[k as keyof Prefs] !== false;
}
