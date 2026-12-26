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

export function Crew({ index, size }: { index: number; size: number }) {
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      <Image
        source={require("../assets/crew.png")}
        resizeMode="stretch"
        style={{ width: size * 3, height: size, left: -size * index }}
      />
    </View>
  );
}
export function AuthScene({
  children,
  back,
  index,
}: {
  children: ReactNode;
  back: () => void;
  index: number;
}) {
  const reduced = useReducedMotion();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.card }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 25,
            paddingBottom: 30,
          }}
        >
          <View style={{ width: "100%", maxWidth: 460, alignSelf: "center" }}>
            <View
              style={{
                height: 60,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Pressable
                accessibilityRole="button"
                onPress={back}
                hitSlop={10}
                style={{ flexDirection: "row", alignItems: "center" }}
              >
                <Ionicons name="chevron-back" size={20} color={colors.ink} />
                <Text style={{ fontWeight: "600" }}>Back</Text>
              </Pressable>
              <Text
                style={{ fontWeight: "900", fontSize: 21, letterSpacing: -1 }}
              >
                Fixora<Text style={{ color: colors.accent }}>.</Text>
              </Text>
            </View>
            <Motion.View
              key={index}
              entering={reduced ? undefined : FadeInDown.duration(330)}
            >
              <Crew index={index} size={104} />
              {children}
            </Motion.View>
          </View>
        </ScrollView>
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
