import { useEffect, useState } from "react";
import { View, Text, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { supabase, supabaseConfig } from "../supabase";
import { Pressable } from "./TouchFeedback";
type Provider = "google" | "apple";
export function ProviderLogin() {
  const [enabled, set] = useState<Provider[]>([]),
    [pending, wait] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(supabaseConfig.url + "/auth/v1/settings", {
      signal: controller.signal,
      headers: { apikey: supabaseConfig.publishableKey },
    })
      .then((r) => r.json())
      .then((r) =>
        set(
          (["google", "apple"] as Provider[]).filter(
            (k) => r.external?.[k] === true,
          ),
        ),
      )
      .catch(() => {});
    return () => controller.abort();
  }, []);
  async function start(provider: Provider) {
    if (pending) return;
    wait(true);
    try {
      const result = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: Linking.createURL("auth/callback"),
          skipBrowserRedirect: true,
        },
      });
      if (result.error || !result.data.url) throw result.error;
      await Linking.openURL(result.data.url);
    } catch {
      Alert.alert("Couldn’t open sign-in", "Try again or use your email.");
    } finally {
      wait(false);
    }
  }
  return enabled.length ? (
    <View style={{ gap: 10, marginVertical: 14 }}>
      {enabled.map((k) => (
        <Pressable
          key={k}
          disabled={pending}
          onPress={() => start(k)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: 13,
            borderRadius: 26,
            borderWidth: 1,
            borderColor: "#ddd",
            backgroundColor: "white",
          }}
        >
          <Ionicons
            name={k === "google" ? "logo-google" : "logo-apple"}
            size={20}
          />
          <Text style={{ fontWeight: "600", fontSize: 15 }}>
            Continue with {k === "apple" ? "Apple" : "Google"}
          </Text>
        </Pressable>
      ))}
    </View>
  ) : null;
}
