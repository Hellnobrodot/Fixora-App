import { useEffect, useState } from "react";
import {
  Text,
  View,
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import A, {
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  interpolate,
  interpolateColor,
  runOnJS,
  withTiming,
  Easing,
  SharedValue,
} from "react-native-reanimated";
import { useIsFocused } from "@react-navigation/native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { colors } from "../constants/theme";
const pages = [
  [
    require("../assets/world0.webp"),
    "Welcome to Fixora",
    "Meet the people who repair, sell and share the tech you use every day.",
  ],
  [
    require("../assets/world1.webp"),
    "Find a repairer",
    "Choose your device, describe the problem and follow your repair.",
  ],
  [
    require("../assets/world2.webp"),
    "Inside the workshop",
    "See how technicians bring laptops back to life, one part at a time.",
  ],
  [
    require("../assets/world3.webp"),
    "Shop for tech",
    "Explore phones, accessories and parts from the Fixora community.",
  ],
] as const;
const cameras = [
  null,
  require("../assets/turn1.webp"),
  require("../assets/turn2.webp"),
  require("../assets/turn3.webp"),
];
function Scene({
  i,
  p,
  w,
  h,
  top,
}: {
  i: number;
  p: SharedValue<number>;
  w: number;
  h: number;
  top: number;
}) {
  const [art, title, copy] = pages[i];
  const reduced = useReducedMotion();
  const hero = Math.min(h * 0.58, w * 1.1);
  const style = useAnimatedStyle((): import("react-native").ViewStyle => {
    const delta = p.value - i,
      d = Math.abs(delta);
    const t = i === 1 && delta < 0 ? Math.min(1, d * 1.65) : Math.min(1, d);
    return {
      opacity: interpolate(t, [0, 0.6, 1], [1, 0.95, 0], "clamp"),
      zIndex: Math.round((1 - t) * 10),
      transform: reduced
        ? []
        : [
            { perspective: 1200 },
            {
              translateX:
                -delta * w * (i === 0 || (i === 1 && delta < 0) ? 0.1 : 0.91),
            },
            { translateY: i === 0 ? -t * h * 0.13 : t * hero * 0.09 },
            { rotateZ: (i === 0 ? 42 * t : -delta * 12) + "deg" },
            {
              rotateY: (i === 0 ? -Math.min(88, 115 * t) : -delta * 28) + "deg",
            },
            { rotateX: (i === 0 ? 28 * t : 22 * t) + "deg" },
            { scale: 1 - 0.46 * t },
          ],
    };
  });
  const copyStyle = useAnimatedStyle(() => {
    const d = p.value - i;
    return {
      opacity: Math.max(0, 1 - Math.abs(d) * (i === 0 ? 4 : 1.75)),
      transform: [{ translateX: reduced ? 0 : -w * d }],
    };
  });
  // Scrub real camera poses on the UI thread. Swap in full resolution at rest.
  const side = Math.floor(Math.min(w, hero - top));
  const spin = useAnimatedStyle(() => {
    const tick = Math.min(9, Math.round(Math.abs(p.value - i) * 13));
    const frame = Math.max(0, tick - 1);
    return {
      opacity: reduced || tick === 0 ? 0 : 1,
      left: -(frame % 3) * side,
      top: -Math.floor(frame / 3) * side,
    };
  });
  const front = useAnimatedStyle(() => ({
    opacity: reduced || Math.abs(p.value - i) < 0.5 / 13 ? 1 : 0,
  }));
  const frame = useAnimatedStyle(() => ({
    borderWidth: Math.min(10, p.value * 42),
    borderRadius: Math.min(44, p.value * 170),
  }));
  return (
    <>
      {i === 0 ? (
        <A.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, s.cover, style, frame]}
        >
          <A.View
            style={[
              {
                paddingHorizontal: 30,
                paddingTop: top + Math.max(15, h * 0.045),
                zIndex: 1,
              },
              copyStyle,
            ]}
          >
            <Text
              style={[
                s.title,
                { textAlign: "center", fontSize: h < 550 ? 29 : 40 },
              ]}
            >
              {title}
            </Text>
            <Text style={[s.copy, { textAlign: "center" }]}>{copy}</Text>
          </A.View>
          <Image
            source={art}
            resizeMode="contain"
            style={{
              position: "absolute",
              bottom: 0,
              width: "100%",
              height: Math.min(h * 0.67, w * 1.15),
            }}
          />
        </A.View>
      ) : (
        <>
          <A.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                width: w,
                height: hero,
                top: 0,
                paddingTop: top,
              },
              style,
            ]}
          >
            <View
              style={{
                width: side,
                height: side,
                overflow: "hidden",
                alignSelf: "center",
              }}
            >
              <A.Image
                fadeDuration={0}
                source={art}
                style={[{ width: side, height: side }, front]}
              />
              <A.Image
                fadeDuration={0}
                source={cameras[i]}
                resizeMode="stretch"
                style={[
                  { position: "absolute", width: side * 3, height: side * 3 },
                  spin,
                ]}
              />
            </View>
          </A.View>
          <A.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                top: hero,
                left: 0,
                width: w,
                paddingHorizontal: 26,
                paddingTop: h * 0.038,
              },
              copyStyle,
            ]}
          >
            <Text style={[s.title, { fontSize: h < 550 ? 25 : 34 }]}>
              {title}
            </Text>
            <Text style={s.copy}>{copy}</Text>
          </A.View>
        </>
      )}
    </>
  );
}
export default function Welcome() {
  const { session } = useAuth(),
    router = useRouter(),
    focused = useIsFocused();
  const { width: w, height } = useWindowDimensions(),
    { top, bottom } = useSafeAreaInsets();
  const h = height - bottom - 116,
    hero = Math.min(h * 0.58, w * 1.1);
  const p = useSharedValue(0),
    origin = useSharedValue(0),
    reduce = useReducedMotion();
  const [page, setPage] = useState(0),
    [touch, setTouch] = useState(false);
  const go = (i: number) => {
    "worklet";
    p.value = withTiming(i, {
      duration: reduce
        ? 0
        : Math.round(280 + 420 * Math.min(1, Math.abs(i - p.value))),
      easing: Easing.inOut(Easing.cubic),
    });
    runOnJS(setPage)(i);
  };
  const gesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onStart(() => {
      origin.value = p.value;
      runOnJS(setTouch)(true);
    })
    .onUpdate((e) => {
      p.value = Math.max(
        0,
        Math.min(3, origin.value - e.translationX / (w * 0.79)),
      );
    })
    .onEnd((e) => {
      const target =
        Math.round(origin.value) +
        (Math.abs(e.velocityX) > 440
          ? -Math.sign(e.velocityX)
          : Math.abs(e.translationX) > w * 0.19
            ? -Math.sign(e.translationX)
            : 0);
      go(Math.max(0, Math.min(3, target)));
    })
    .onFinalize((_, ok) => {
      if (!ok) go(Math.round(p.value));
      runOnJS(setTouch)(false);
    });
  useEffect(() => {
    if (touch || reduce || !focused || page === 3) return;
    const id = setTimeout(() => go(page + 1), page === 0 ? 4200 : 4800);
    return () => clearTimeout(id);
  }, [page, touch, reduce, focused]);
  const bg = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      p.value,
      [0, 0.38, 1, 2, 3],
      [colors.blue, "#102E71", colors.blue, "#8DCBFF", colors.blue],
    ),
  }));
  const foot = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      p.value,
      [0, 0.48, 1],
      [colors.blue, colors.card, colors.card],
    ),
  }));
  if (focused && session) return <Redirect href="/" />;
  return (
    <A.View style={[{ flex: 1 }, foot]}>
      <GestureDetector gesture={gesture}>
        <View collapsable={false} style={{ height: h, overflow: "hidden" }}>
          <A.View
            style={[{ position: "absolute", width: w, height: hero }, bg]}
          />
          {pages.map((_, i) => (
            <Scene key={i} {...{ i, p, w, h, top }} />
          ))}
        </View>
      </GestureDetector>
      <View
        style={{
          height: 44,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        {pages.map((v, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={v[1]}
            accessibilityState={{ selected: page === i }}
            onPress={() => go(i)}
            style={{ paddingVertical: 14, paddingHorizontal: 6 }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  page === i
                    ? colors.ink
                    : page === 0
                      ? "#A4CCFF"
                      : colors.line,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", paddingHorizontal: 23, gap: 12 }}>
        {["Sign in", "Sign up"].map((label, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            onPress={() => router.push(i ? "/sign-up" : "/sign-in")}
            style={({ pressed }) => [
              s.btn,
              {
                backgroundColor: i ? colors.ink : colors.card,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 16,
                color: i ? colors.card : colors.ink,
                fontWeight: "700",
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </A.View>
  );
}
const s = StyleSheet.create({
  cover: {
    backgroundColor: "#CDE6FF",
    overflow: "hidden",
    borderColor: "#123672",
  },
  title: { fontWeight: "800", letterSpacing: -1.5, color: colors.ink },
  copy: { fontSize: 16, lineHeight: 22, color: "#334866", marginTop: 11 },
  btn: {
    borderColor: colors.ink,
    borderWidth: 1,
    height: 53,
    flex: 1,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
