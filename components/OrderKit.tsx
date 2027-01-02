import { Pressable } from "./TouchFeedback";
import React, { useState, useRef, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  Clipboard,
  Platform,
  Vibration,
  StyleSheet,
  Animated,
  PanResponder,
  useWindowDimensions,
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
  accent: { fontFamily: "JakartaBold", color: colors.ink, fontSize: 13 },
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
        backgroundColor: light ? "#efeff1" : "#090909",
        borderRadius: 15,
        alignItems: "center",
      })}
    >
      <Text style={[ui.accent, { color: light ? "#111" : "white" }]}>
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
  const index = Math.max(0, items.indexOf(value)),
    x = useRef(new Animated.Value(index)).current;
  const pager = useRef<((i: number) => void) | null>(null);
  const animate = (i: number) =>
    Animated.spring(x, {
      toValue: i,
      stiffness: 230,
      damping: 26,
      mass: 0.85,
      useNativeDriver: false,
    }).start();
  useEffect(() => {
    if (!pager.current) animate(index);
  }, [index]);
  const move = (i: number) => {
    if (pager.current) {
      pager.current(i);
      return;
    }
    animate(i);
    if (i !== index) {
      Vibration.vibrate(10);
      set(items[i]);
    }
  };
  const handlers = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.65,
    onPanResponderGrant: () => x.stopAnimation(),
    onPanResponderMove: (_, g) =>
      x.setValue(
        Math.max(
          0,
          Math.min(
            items.length - 1,
            index - Math.max(-1, Math.min(1, g.dx / 170)),
          ),
        ),
      ),
    onPanResponderTerminate: () => animate(index),
    onPanResponderRelease: (_, g) => {
      const i = index + (g.dx < 0 ? 1 : -1);
      move(
        items[i] && (Math.abs(g.dx) > 52 || Math.abs(g.vx) > 0.4) ? i : index,
      );
    },
  }).panHandlers;
  return { handlers, x, index, move, items, pager, set };
}
// The native scroll offset is the sole source of position for both the pages and indicator.
export function OrderPager({
  swipe,
  children,
  inline = false,
}: {
  swipe: ReturnType<typeof useSwipe>;
  children: (filter: string) => React.ReactNode;
  inline?: boolean;
}) {
  const scroll = useRef<ScrollView>(null),
    [width, measure] = useState(useWindowDimensions().width);
  const { index, items, x, pager, set } = swipe;
  const settled = useRef(index);
  const startIndex = useRef(index);
  const seek = (i: number, animated: boolean) =>
    scroll.current?.scrollTo({ x: width * i, animated });
  useEffect(() => {
    if (!width) return;
    pager.current = (i) => seek(i, true);
    return () => {
      pager.current = null;
    };
  }, [width]);
  useEffect(() => {
    if (width && index !== settled.current) seek(index, true);
  }, [index]);
  return (
    <View
      style={inline ? { marginTop: 10 } : { flex: 1 }}
      onLayout={(e) => {if(e.nativeEvent.layout.width>0)measure(e.nativeEvent.layout.width)}}
    >
      {!!width && (
        <ScrollView
          key={width}
          ref={scroll}
          horizontal
          pagingEnabled
          directionalLockEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          contentOffset={{ x: startIndex.current * width, y: 0 }}

          onScroll={(e) =>
            x.setValue(
              Math.min(
                items.length - 1,
                Math.max(0, e.nativeEvent.contentOffset.x / width),
              ),
            )
          }
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => {
            const i = Math.max(
              0,
              Math.min(
                items.length - 1,
                Math.round(e.nativeEvent.contentOffset.x / width),
              ),
            );
            x.setValue(i);
            settled.current = i;
            startIndex.current = i;
            if (i !== index) {
              Vibration.vibrate(9);
              set(items[i]);
            }
          }}
        >
          {items.map((item, i) => (
            <View
              key={item}
              style={{ width }}
              accessibilityElementsHidden={i !== index}
              importantForAccessibility={
                i === index ? "auto" : "no-hide-descendants"
              }
            >
              {children(item)}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
export function FilterRail({ swipe }: { swipe: ReturnType<typeof useSwipe> }) {
  const { items, index, move, x } = swipe,
    ref = useRef<ScrollView>(null);
  const [width, w] = useState(320);
  const sizes = items.map((k) => Math.max(68, k.length * 7.4 + 32)),
    left = sizes.map((_, i) =>
      sizes.slice(0, i).reduce((a, b) => a + b + 6, 0),
    );
  useEffect(() => {
    ref.current?.scrollTo({
      x: Math.max(0, left[index] + sizes[index] / 2 - width / 2),
      animated: true,
    });
  }, [index, width]);
  if (items.length < 2) return null;
  const range = items.flatMap((_, i) =>
    i === items.length - 1 ? [i] : [i, i + 0.5],
  );
  const interp = (f: (i: number, half: boolean) => number) =>
    x.interpolate({
      inputRange: range,
      outputRange: range.map((i) => f(Math.floor(i), i % 1 !== 0)),
      extrapolate: "clamp",
    });
  return (
    <ScrollView
      ref={ref}
      horizontal
      onLayout={(e) => w(e.nativeEvent.layout.width)}
      style={{ flexGrow: 0 }}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        gap: 6,
        backgroundColor: "#ececef",
        borderRadius: 22,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          height: 42,
          borderRadius: 22,
          backgroundColor: "#090909",
          left: interp((i, h) => left[i] + (h ? sizes[i] * 0.26 : 0)),
          width: interp((i, h) =>
            h ? (sizes[i] + sizes[i + 1]) * 0.74 + 6 : sizes[i],
          ),
        }}
      />
      {items.map((k, i) => (
        <Pressable
          key={k}
          accessibilityRole="tab"
          accessibilityState={{ selected: index === i }}
          onPress={() => move(i)}
          style={{
            width: sizes[i],
            height: 42,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            overflow: "hidden",
          }}
        >
          <Animated.Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{
              fontFamily: "JakartaBold",
              fontSize: 13,
              color: x.interpolate({
                inputRange: [i - 1, i - 0.5, i, i + 0.5, i + 1],
                outputRange: ["#191919", "#ddd", "#fff", "#ddd", "#191919"],
                extrapolate: "clamp",
              }),
            }}
          >
            {k}
          </Animated.Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
export function Page({
  alternateSwipe,
  title,
  children,
  items = [],
  value = "",
  set = () => {},
}: {
  alternateSwipe?: ReturnType<typeof useSwipe>;
  title: string;
  children: React.ReactNode | ((key: string) => React.ReactNode);
  items?: string[];
  value?: string;
  set?: (v: string) => void;
}) {
  const router = useRouter(),
    swipe = useSwipe(items, value, set);
  const renderPage = (key: string) => (
    <ScrollView
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 14, paddingBottom: 80, gap: 12 }}
    >
      {typeof children === "function" ? children(key) : children}
    </ScrollView>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f6fb" }}>
      <BlurView
        intensity={65}
        tint="light"
        experimentalBlurMethod={Platform.OS==="android"&&Number(Platform.Version)<31?"none":"dimezisBlurView"}
        style={{ padding: 16, gap: 14 }}
      >
        <View style={ui.row}>
          <Pressable hitSlop={10} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={23} />
          </Pressable>
          <Text style={[ui.title, { fontSize: 19, flex: 1 }]}>{title}</Text>
<View style={{width:32}}/>
        </View>
        <FilterRail swipe={swipe} />
      </BlurView>
      {typeof children === "function" && items.length > 1 ? (
        <OrderPager swipe={swipe}>{renderPage}</OrderPager>
      ) : (
        <View
          style={{ flex: 1 }}
          {...(alternateSwipe?.handlers ??
            (items.length ? swipe.handlers : {}))}
        >
          {renderPage(value)}
        </View>
      )}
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
