import Storage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Alert } from "react-native";
export function usePins(uid: string, kind: string) {
  const key = "pins:" + kind + ":" + uid;
  const [ids, set] = useState<string[]>([]);
  useEffect(() => {
    let ok = true;
    set([]);
    Storage.getItem(key)
      .then((s) => {
        if (ok && s) set(JSON.parse(s));
      })
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, [key]);
  const rank = (id: string) => (ids.includes(id) ? ids.indexOf(id) : 4);
  return {
    sorted: <T extends { id: string }>(rows: T[]) =>
      [...rows].sort((a, b) => rank(a.id) - rank(b.id)),
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => {
      const next = ids.includes(id)
        ? ids.filter((x) => x !== id)
        : kind.startsWith("message:") ? [id] : [id, ...ids];
      if (next.length > 3)
        return Alert.alert(
          "Three pins maximum",
          "Unpin another " + kind + " first.",
        );
      set(next);
      Storage.setItem(key, JSON.stringify(next)).catch(() => {
        set(ids);
        Alert.alert("Could not save pin");
      });
    },
  };
}
