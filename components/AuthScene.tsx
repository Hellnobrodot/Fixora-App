import { useState, useEffect, ReactNode } from "react";
import {
  Image,
  View,
  Text,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Motion, {
  FadeInDown,
  FadeInUp,
  useReducedMotion,
} from "react-native-reanimated";
import { colors } from "../constants/theme";

import { LiveBear, type Mood } from "./LiveBear";
import { useWindowDimensions, Keyboard } from "react-native";
export function AuthScene({
  children,
  back,
  index,
  mood = "idle",
  look = 0,
  progress = 0,
}: {
  children: ReactNode;
  back: () => void;
  index: number;
  mood?: Mood;
  look?: number;
  progress?: number;
}) {
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  const size = keyboard ? 88 : Math.min(height * 0.235, 210);
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.blue }}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={{
            alignItems: "center",
            paddingTop: keyboard ? 0 : 15,
            height: size + (keyboard ? 0 : 15),
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 16,
              width: size * 1.5,
              height: size * 1.5,
              borderRadius: size,
              backgroundColor: "#FFFFFF1A",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 32,
              width: size * 1.2,
              height: size * 1.2,
              borderRadius: size,
              backgroundColor: "#FFFFFF22",
            }}
          />
          <LiveBear size={size} mood={mood} look={look} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={back}
            hitSlop={10}
            style={{
              position: "absolute",
              left: 20,
              top: 10,
              width: 42,
              height: 42,
              borderRadius: 23,
              backgroundColor: "#FFFFFF26",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Ionicons name="arrow-back" size={23} color={colors.card} />
          </Pressable>
          <Text
            style={{
              position: "absolute",
              right: 20,
              top: 18,
              color: colors.card,
              fontWeight: "900",
              letterSpacing: -1,
              fontSize: 21,
            }}
          >
            Fixora.
          </Text>
        </View>
        <View
          style={{
            flex: 1,
            overflow: "hidden",
            borderTopLeftRadius: 34,
            borderTopRightRadius: 34,
            backgroundColor: colors.card,
          }}
        >
          <ScrollView
            key={index}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 26,
              paddingBottom: 48,
              paddingTop: keyboard ? 12 : 22,
            }}
          >
            <Motion.View
              entering={reduced ? undefined : FadeInDown.duration(260)}
              style={{ width: "100%", alignSelf: "center", maxWidth: 470 }}
            >
              {progress > 0 && (
                <View
                  style={{ flexDirection: "row", gap: 6, marginBottom: 14 }}
                >
                  {[1, 2, 3].map((i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        height: 4,
                        borderRadius: 4,
                        backgroundColor:
                          i <= progress ? colors.blue : colors.line,
                      }}
                    />
                  ))}
                </View>
              )}
              {children}
            </Motion.View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Help({ children }: { children: string }) {
  const [open, set] = useState(false);
  return (
    <View style={{ marginTop: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => set(!open)}
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          paddingVertical: 10,
        }}
      >
        <Text style={{ color: colors.ink, fontWeight: "600" }}>
          Didn’t get a code?
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} />
      </Pressable>
      {open && (
        <Motion.Text
          entering={FadeInUp.duration(180)}
          style={{ color: colors.muted, lineHeight: 21 }}
        >
          {children}
        </Motion.Text>
      )}
    </View>
  );
}
export function useCooldown() {
  const [left, set] = useState(0);
  useEffect(() => {
    if (!left) return;
    const id = setTimeout(() => set(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return { left, start: () => set(60) };
}
