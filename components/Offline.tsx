import { retryWatches } from "./Watching";
import { useEffect, useState } from "react";
import { AppState, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabaseConfig } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { flush, queued } from "../data/outbox";
import { warm } from "../data/warm";

export function Offline() {
  const uid = useAuth().session?.user.id || "";
  const [offline, set] = useState(false);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    let warmed = false;
    const idle = setTimeout(() => {
      warmed = true;
      if (active && uid && AppState.currentState === "active")
        void warm(uid).catch(() => {});
    }, 15000);
    let active = true,
      busy = false,
      next = 0;
    async function check(force = false) {
      if (!active || busy || AppState.currentState !== "active") return;
      const pending = queued(uid).some((m) => !m.failed);
      if (!force && !pending && Date.now() < next) return;
      busy = true;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        await fetch(supabaseConfig.url + "/auth/v1/health", {
          method: "HEAD",
          signal: controller.signal,
        });
        if (!active) return;
        set(false);
        next = Date.now() + 45000;
        if (pending) void flush();
        if (uid) void retryWatches(uid);
        if (uid && warmed) void warm(uid).catch(() => {});
      } catch {
        if (active) {
          set(true);
          next = Date.now() + 10000;
        }
      } finally {
        busy = false;
        clearTimeout(timer);
      }
    }
    const start = setTimeout(() => void check(true), 1200);
    const timer = setInterval(() => void check(), 5000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void check(true);
    });
    return () => {
      active = false;
      clearTimeout(start);
      clearTimeout(idle);
      clearInterval(timer);
      sub.remove();
    };
  }, [uid]);
  if (!offline) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        alignSelf: "center",
        top: Math.max(0, insets.top - 20),
        borderRadius: 10,
        paddingHorizontal: 10,
        backgroundColor: "#202935",
        elevation: 8,
        zIndex: 120,
      }}
    >
      <Text style={{ fontFamily: "JakartaSemi", fontSize: 11, color: "white" }}>
        Offline
      </Text>
    </View>
  );
}
