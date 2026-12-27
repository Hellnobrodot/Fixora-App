import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "./AuthContext";
export const methods = [
  "MTN MoMo",
  "Telecel Cash",
  "AT Money",
  "Card",
] as const;
export function usePreference() {
  const { session } = useAuth();
  const [value, set] = useState("");
  const key = session ? "payment-preference:" + session.user.id : "";
  useFocusEffect(
    useCallback(() => {
      let live = true;
      set("");
      if (key)
        AsyncStorage.getItem(key)
          .then((v) => {
            if (live) set(v || "");
          })
          .catch(() => {});
      return () => {
        live = false;
      };
    }, [key]),
  );
  return {
    value,
    save: async (v: string) => {
      if (!key) throw Error();
      await AsyncStorage.setItem(key, v);
      set(v);
    },
  };
}
