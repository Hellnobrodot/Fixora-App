import { useState, useRef, useEffect } from "react";
import { Text, View, ScrollView, Image, Vibration } from "react-native";
import { Pressable } from "./TouchFeedback";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Defs, LinearGradient, Stop, Circle } from "react-native-svg";
const backdrops: Record<string, number> = {
  repair: require("../assets/home/fixora-home-banner.png"),
  store: require("../assets/scenes/shop.webp"),
  cover1: require("../assets/identities/cover1.jpg"),
  cover2: require("../assets/identities/cover2.jpg"),
};
const tones: Record<string, string[]> = {
  bright: ["#ffffff", "#fddf85"],
  smooth: ["#ffe5da", "#d588a4"],
  cross_process: ["#fffbb4", "#438a90", "#16183c"],
  strong_contrast: ["white", "#aaa", "#111", "black"],
  lighter: ["#effcff", "#92ccff", "#f4be91"],
  negative: ["#10101a", "#795ca8", "#ddffdf"],
  vintage: ["#fff1bb", "#dda176", "#733d36"],
};
const tabs = ["Filters", "Effects", "Backgrounds"];
function tab(k: string) {
  return backdrops[k] ? 2 : ["bright", "smooth"].includes(k) ? 1 : 0;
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
      ref.current?.scrollTo({ x: i * 74, animated: true });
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
          paddingHorizontal: Math.max(0, (width - 74) / 2),
        }}
        snapToInterval={74}
        decelerationRate="fast"
        scrollEventThrottle={32}
        onScrollBeginDrag={() => (drag.current = true)}
        onScroll={(e) => {
          if (drag.current)
            select(Math.round(e.nativeEvent.contentOffset.x / 74));
        }}
        onScrollEndDrag={(e) => {
          if (Math.abs(e.nativeEvent.velocity?.x || 0) < 0.02)
            drag.current = false;
        }}
        onMomentumScrollEnd={(e) => {
          if (drag.current)
            select(Math.round(e.nativeEvent.contentOffset.x / 74));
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
              ref.current?.scrollTo({ x: j * 74, animated: true });
            }}
            style={{
              width: 74,
              height: 74,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 37,
              borderWidth: 3,
              borderColor: value === k ? "white" : "transparent",
            }}
          >
            {backdrops[k] ? (
              <Image
                source={backdrops[k]}
                style={{ width: 60, height: 60, borderRadius: 30 }}
              />
            ) : tones[k] ? (
              <Svg width={60} height={60}>
                <Defs>
                  <LinearGradient
                    id={"look" + k}
                    x1="0%"
                    x2="0%"
                    y1="0%"
                    y2="100%"
                  >
                    {tones[k].map((c, n) => (
                      <Stop
                        key={n}
                        offset={n / (tones[k].length - 1)}
                        stopColor={c}
                      />
                    ))}
                  </LinearGradient>
                </Defs>
                <Circle cx={30} cy={30} r={30} fill={"url(#look" + k + ")"} />
              </Svg>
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
