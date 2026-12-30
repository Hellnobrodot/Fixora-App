import { useState, useEffect, useRef } from "react";
import { Pressable } from "./TouchFeedback";
import { AppState, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Scene } from "./Scene";
import { supabaseConfig } from "../supabase";
export function Offline() {
  const [offline, set] = useState(false),
    [hidden, hide] = useState(false),
    insets = useSafeAreaInsets(),
    retry = useRef(() => {});
  useEffect(() => {
    let active = true,
      busy = false;
    async function check() {
      if (!active || busy || AppState.currentState === "background") return;
      busy = true;
      const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), 8000);
      try {
        await fetch(supabaseConfig.url + "/auth/v1/health", {
          method: "HEAD",
          signal: controller.signal,
        });
        if (active) {
          set(false);
          hide(false);
        }
      } catch {
        if (active) set(true);
      } finally {
        busy = false;
        clearTimeout(timer);
      }
    }
    retry.current = check;
    void check();
    const timer = setInterval(check, 45000),
      sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void check();
      });
    return () => {
      active = false;
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  if (!offline) return null;
  return (
    <View
      style={{
        position: "absolute",
        top: insets.top + 6,
        left: 16,
        right: 16,
        padding: 14,
        borderRadius: 18,
        backgroundColor: "white",
        elevation: 8,
        zIndex: 120,
      }}
    >
      {!hidden && <Scene name="offline" width={145} />}
      <Pressable onPress={() => hide(!hidden)}>
        <Text style={{ fontFamily: "JakartaBold", textAlign: "center" }}>
          Can’t connect to Brelap
        </Text>
      </Pressable>
      {!hidden && (
        <>
          <Text style={{ textAlign: "center", marginVertical: 8 }}>
            Check Wi-Fi or mobile data and try again.
          </Text>
          <View
            style={{ flexDirection: "row", justifyContent: "space-around" }}
          >
            <Pressable onPress={() => hide(true)}>
              <Text style={{ padding: 10 }}>Minimize</Text>
            </Pressable>
            <Pressable onPress={() => retry.current()}>
              <Text
                style={{
                  padding: 10,
                  fontFamily: "JakartaBold",
                  color: "#2D7FF9",
                }}
              >
                Retry
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
