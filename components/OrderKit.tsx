import React, { useState, useRef, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  Pressable,
  Clipboard,
  Vibration,
  StyleSheet,
  PanResponder,
} from "react-native";
import { BlurView } from "expo-blur";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import A, { FadeInDown } from "react-native-reanimated";
import { useRouter } from "expo-router";
import { colors } from "../constants/theme";
export const ui = StyleSheet.create({
  card: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 20,
    gap: 11,
    borderWidth: 1,
    borderColor: "#edf0f6",
  },
  row: { flexDirection: "row", gap: 10, alignItems: "center" },
  wrap: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  title: { fontFamily: "JakartaBold", fontSize: 16, color: colors.ink },
  meta: {
    fontFamily: "Jakarta",
    fontSize: 13,
    lineHeight: 19,
    color: "#55647c",
  },
  field: {
    fontFamily: "Jakarta",
    color: colors.ink,
    fontSize: 15,
    padding: 13,
    backgroundColor: "#f2f5fa",
    borderRadius: 14,
  },
  accent: { fontFamily: "JakartaBold", color: colors.blue, fontSize: 13 },
});
export function CopyId({ value }: { value: string }) {
  const [done, set] = useState(false);
  useEffect(() => {
    if (done) {
      const t = setTimeout(() => set(false), 1600);
      return () => clearTimeout(t);
    }
  }, [done]);
  return (
    <Pressable
      accessibilityLabel={"Copy tracking ID " + value}
      hitSlop={5}
      style={[ui.row, { maxWidth: "100%", paddingVertical: 4 }]}
      onPress={(e) => {
        e.stopPropagation();
        Clipboard.setString(value);
        Vibration.vibrate(15);
        set(true);
      }}
    >
      <Ionicons
        name={done ? "checkmark-circle" : "copy-outline"}
        size={16}
        color={colors.blue}
      />
      <Text
        numberOfLines={1}
        ellipsizeMode="middle"
        style={[ui.accent, { flexShrink: 1 }]}
      >
        {done ? "Copied" : value}
      </Text>
    </Pressable>
  );
}
export function Btn({
  label,
  onPress,
  light = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  light?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: light ? "#edf3ff" : colors.blue,
        borderRadius: 15,
        alignItems: "center",
      })}
    >
      <Text style={[ui.accent, { color: light ? "#195ec1" : "white" }]}>
        {label}
      </Text>
    </Pressable>
  );
}
export function useSwipe(
  items: string[],
  value: string,
  set: (v: string) => void,
) {
  return PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      const to = items[items.indexOf(value) + (g.dx < 0 ? 1 : -1)];
      if (to && Math.abs(g.dx) > 42) {
        Vibration.vibrate(9);
        set(to);
      }
    },
  }).panHandlers;
}
export function Page({
  title,
  children,
  items = [],
  value = "",
  set = () => {},
}: {
  title: string;
  children: React.ReactNode;
  items?: string[];
  value?: string;
  set?: (v: string) => void;
}) {
  const router = useRouter(),
    ref = useRef<ScrollView>(null);
  const swipe = useSwipe(items, value, set);
  useEffect(
    () =>
      ref.current?.scrollTo({
        x: Math.max(0, items.indexOf(value) - 1) * 91,
        animated: true,
      }),
    [value],
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f6fb" }}>
      <BlurView
        intensity={65}
        tint="light"
        experimentalBlurMethod="dimezisBlurView"
        style={{ padding: 16, gap: 14 }}
      >
        <View style={ui.row}>
          <Pressable hitSlop={10} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={23} />
          </Pressable>
          <Text style={[ui.title, { fontSize: 19, flex: 1 }]}>{title}</Text>
          <Pressable hitSlop={10} onPress={() => router.push("/notifications")}>
            <Ionicons name="notifications-outline" size={21} />
          </Pressable>
        </View>
        {!!items.length && (
          <ScrollView
            horizontal
            ref={ref}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
          >
            {items.map((k) => (
              <Btn
                key={k}
                label={k}
                light={k !== value}
                onPress={() => set(k)}
              />
            ))}
          </ScrollView>
        )}
      </BlurView>
      <View style={{ flex: 1 }} {...(items.length ? swipe : {})}>
        <ScrollView
          key={value}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: 14, paddingBottom: 80 }}
        >
          <A.View entering={FadeInDown.duration(190)} style={{ gap: 12 }}>
            {children}
          </A.View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
export function Help({ id, kind = "order" }: { id: string; kind?: string }) {
  const router = useRouter();
  return (
    <Btn
      light
      label="Report a problem or request a return"
      onPress={() =>
        router.push(("/report-order?id=" + id + "&kind=" + kind) as never)
      }
    />
  );
}
export function BusinessLinks({ repair = false }: { repair?: boolean }) {
  const router = useRouter();
  return (
    <View style={ui.wrap}>
      {[
        [
          repair ? "Pending repair orders" : "Vendor orders",
          repair ? "/repair-orders?work=1" : "/vendor-orders",
        ],
        ["Analytics", "/business?tab=" + (repair ? "Repairs" : "Shop")],
        ["Services", "/services-manage"],
      ].map(([label, path], i) => (
        <Btn
          key={path}
          light={!!i}
          label={label}
          onPress={() => router.push(path as never)}
        />
      ))}
    </View>
  );
}
