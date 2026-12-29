import { useState, useRef, useEffect } from "react";
import {
  NativeModules,
  Text,
  View,
  ScrollView,
  Image,
  Vibration,
} from "react-native";
import { Pressable } from "./TouchFeedback";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Defs, LinearGradient, Stop, Circle } from "react-native-svg";
const backdrops: Record<string, number> = {
  repair: require("../assets/home/fixora-home-banner.png"),
  store: require("../assets/scenes/shop.webp"),
  cover1: require("../assets/identities/cover1.jpg"),
  cover2: require("../assets/identities/cover2.jpg"),
};
export const extraLooks =
  NativeModules.FixoraLiveEffects?.version >= 3
    ? {
        ...(NativeModules.FixoraLiveEffects.version >= 4
          ? { mono: "Black & white", noir: "Noir" }
          : {}),
        glasses: "Round glasses",
        neon: "Neon frames",
        shades: "Midnight shades",
        sparkle: "Stardust · soft skin",
        color_negative: "Film negative",
        darker: "Twilight",
        increase_contrast: "Punch",
        linear_contrast: "Matte",
        medium_contrast: "Studio contrast",
      }
    : {};
const icons: Record<string, "glasses" | "glasses-outline" | "sparkles"> = {
  glasses: "glasses-outline",
  neon: "glasses-outline",
  shades: "glasses",
  sparkle: "sparkles",
};
const tones: Record<string, string[]> = {
  mono: ["#fafafa", "#777", "#333"],
  noir: ["white", "#111", "black"],
  darker: ["#624068", "#0e101b"],
  linear_contrast: ["#eee8de", "#4b4b48"],
  medium_contrast: ["#fff", "#887875", "#162430"],
  increase_contrast: ["#ffc163", "#fe5359", "#1f1927"],
  color_negative: ["#21122c", "#3dcab9", "#f4e694"],
  bright: ["#ffffff", "#fddf85"],
  smooth: ["#ffe5da", "#d588a4"],
  cross_process: ["#fffbb4", "#438a90", "#16183c"],
  strong_contrast: ["white", "#aaa", "#111", "black"],
  lighter: ["#effcff", "#92ccff", "#f4be91"],
  negative: ["#10101a", "#795ca8", "#ddffdf"],
  vintage: ["#fff1bb", "#dda176", "#733d36"],
};
const photos = new Map<string, string>();
function Portrait({ mode }: { mode: string }) {
  const [src, set] = useState(photos.get(mode));
  useEffect(() => {
    let alive = true;
    const module = NativeModules.FixoraLiveEffects;
    if (!src && module?.version >= 4)
      module
        .thumbnail(mode)
        .then((uri: string) => {
          photos.set(mode, uri);
          if (alive) set(uri);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mode]);
  return (
    <Image
      source={src ? { uri: src } : require("../assets/lenses/portrait.jpg")}
      style={{ width: 70, height: 70, borderRadius: 35 }}
    />
  );
}
const tabs = ["Filters", "Effects", "Backgrounds"];
function tab(k: string) {
  return backdrops[k]
    ? 2
    : icons[k] || ["bright", "smooth"].includes(k)
      ? 1
      : 0;
}
export function LookRail({
  options,
  value,
  choose,
  disabled = false,
}: {
  options: Record<string, string>;
  value: string;
  choose: (key: string) => void;
  disabled?: boolean;
}) {
  const [section, change] = useState(tab(value)),
    [width, resize] = useState(0);
  const ref = useRef<ScrollView>(null),
    keys = Object.keys(options).filter(
      (k) => ["off", "original"].includes(k) || tab(k) === section,
    );
  const i = keys.indexOf(value),
    drag = useRef(false),
    latest = useRef(value);
  useEffect(() => {
    latest.current = value;
    if (!drag.current && i >= 0)
      ref.current?.scrollTo({ x: i * 84, animated: true });
  }, [value, width, section]);
  function select(index: number) {
    const k = keys[index];
    if (!disabled && k && k !== latest.current) {
      latest.current = k;
      choose(k);
      Vibration.vibrate(7);
    }
  }
  return (
    <View
      style={{ gap: 7, paddingVertical: 8 }}
      onLayout={(e) => resize(e.nativeEvent.layout.width)}
    >
      <Text
        style={{
          color: "white",
          fontWeight: "600",
          alignSelf: "center",
          backgroundColor: "#0008",
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 4,
        }}
      >
        {section === 2 ? "Green screen · " : ""}
        {options[value]?.replace("Green screen · ", "")}
      </Text>
      <ScrollView
        horizontal
        ref={ref}
        scrollEnabled={!disabled}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: Math.max(0, (width - 84) / 2),
        }}
        snapToInterval={84}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScrollBeginDrag={() => (drag.current = true)}
        onScroll={(e) => {
          if (drag.current)
            select(Math.round(e.nativeEvent.contentOffset.x / 84));
        }}
        onScrollEndDrag={(e) => {
          if (Math.abs(e.nativeEvent.velocity?.x || 0) < 0.02)
            drag.current = false;
        }}
        onMomentumScrollEnd={(e) => {
          if (drag.current)
            select(Math.round(e.nativeEvent.contentOffset.x / 84));
          drag.current = false;
        }}
      >
        {keys.map((k, j) => (
          <Pressable
            key={k}
            disabled={disabled}
            accessibilityLabel={options[k]}
            accessibilityState={{ selected: k === value }}
            onPress={() => {
              drag.current = false;
              select(j);
              ref.current?.scrollTo({ x: j * 84, animated: true });
            }}
            style={{
              width: 84,
              height: 84,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 42,
              borderWidth: 3,
              borderColor: value === k ? "white" : "transparent",
            }}
          >
            {backdrops[k] ? (
              <Image
                source={backdrops[k]}
                style={{ width: 70, height: 70, borderRadius: 35 }}
              />
            ) : icons[k] ? (
              <View
                style={{
                  width: 70,
                  height: 70,
                  borderRadius: 35,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    k === "neon"
                      ? "#153257"
                      : k === "sparkle"
                        ? "#7535a5"
                        : "#eee",
                }}
              >
                <Ionicons
                  name={icons[k]}
                  color={
                    k === "neon"
                      ? "#40ecff"
                      : k === "sparkle"
                        ? "#ffeb72"
                        : "#171719"
                  }
                  size={36}
                />
              </View>
            ) : tones[k] ? (
              <Portrait mode={k} />
            ) : (
              <View
                style={{
                  backgroundColor: "white",
                  padding: 17,
                  borderRadius: 31,
                }}
              >
                <Ionicons name="remove-circle" size={26} color="black" />
              </View>
            )}
            <Text
              numberOfLines={1}
              style={{
                position: "absolute",
                bottom: 2,
                color: "white",
                fontSize: 10,
                fontWeight: "700",
                backgroundColor: "#111a",
                paddingHorizontal: 5,
                borderRadius: 6,
                maxWidth: 80,
              }}
            >
              {options[k]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          backgroundColor: "#0009",
          borderRadius: 24,
        }}
      >
        {tabs.map(
          (name, n) =>
            Object.keys(options).some((k) => tab(k) === n) && (
              <Pressable
                key={name}
                disabled={disabled}
                onPress={() => {
                  if (section === n) return;
                  drag.current = false;
                  change(n);
                  select(0);
                  ref.current?.scrollTo({ x: 0, animated: false });
                }}
                style={{
                  padding: 12,
                  borderRadius: 24,
                  backgroundColor: section === n ? "#ffffff30" : "transparent",
                }}
              >
                <Text style={{ color: "white", fontWeight: "600" }}>
                  {name}
                </Text>
              </Pressable>
            ),
        )}
      </View>
    </View>
  );
}
