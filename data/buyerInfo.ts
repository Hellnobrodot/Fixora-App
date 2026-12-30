import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "../supabase";
import { useAuth } from "./AuthContext";
export async function saveAddress(destination: string, selected?: boolean) {
  const { data, error } = await supabase.rpc("buyer_info", {
    destination: destination.trim(),
    method_selected: selected,
  });
  if (error) throw error;
  return data as string;
}
export function useAddress(selected: boolean, ready: boolean) {
  const uid = useAuth().session?.user.id;
  const [value, set] = useState<{ uid: string; address: string }>();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (uid && ready)
        supabase
          .rpc("buyer_info", { method_selected: selected })
          .then(({ data, error }) => {
            if (active && !error) set({ uid, address: data || "" });
          });
      return () => {
        active = false;
      };
    }, [uid, selected, ready]),
  );
  return value?.uid === uid ? value?.address : undefined;
}
