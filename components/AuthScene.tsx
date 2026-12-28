
import { useState, useEffect, ReactNode } from "react";
import { Pressable } from "./TouchFeedback";
import {
  Image,
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FilledIcon as Ionicons } from "./FilledIcon";
import Motion, {
  FadeInDown,
  FadeInUp,
  useReducedMotion,
} from "react-native-reanimated";
import { colors } from "../constants/theme";

import { LiveFlame, type Mood } from "./LiveFlame";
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
  const size = keyboard ? 82 : Math.min(height * 0.198, 174);
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.soft }}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={{
            height: size + 8,
            alignItems: "center",
            justifyContent: "flex-end",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={back}
            hitSlop={8}
            style={{
              position: "absolute",
              left: 22,
              top: 11,
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.card,
            }}
          >
            <Ionicons name="chevron-back" color={colors.ink} size={21} />
          </Pressable>
          <Text
            style={{
              position: "absolute",
              right: 23,
              top: 19,
              fontFamily: "JakartaBold",
              fontSize: 20,
              letterSpacing: -1,
              color: colors.ink,
            }}
          >
            Fixora<Text style={{ color: colors.blue }}>.</Text>
          </Text>
          <LiveFlame size={size} mood={mood} look={look} />
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            overflow: "hidden",
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            key={index}
            contentContainerStyle={{
              paddingTop: keyboard ? 16 : 24,
              paddingBottom: 48,
              paddingHorizontal: 24,
            }}
          >
            <Motion.View
              entering={reduced ? undefined : FadeInDown.duration(230)}
              style={{ width: "100%", maxWidth: 460, alignSelf: "center" }}
            >
              {progress > 0 && (
                <View
                  style={{ flexDirection: "row", gap: 6, marginBottom: 18 }}
                >
                  {[1, 2, 3].map((n) => (
                    <View
                      key={n}
                      style={{
                        flex: 1,
                        borderRadius: 3,
                        height: 4,
                        backgroundColor:
                          n <= progress ? colors.blue : colors.line,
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
        <Text style={{ color: colors.ink, fontFamily: "JakartaSemi" }}>
          Didn’t get a code?
        </Text>
        {open ? (
          <Ionicons name="caret-up" size={18} color={colors.ink} />
        ) : (
          <Ionicons name="caret-down" size={18} color={colors.ink} />
        )}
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
