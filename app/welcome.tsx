import { Image } from "../components/DeviceImage";
import Storage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Pressable } from "../components/TouchFeedback";
import { Text, View, StyleSheet, useWindowDimensions } from "react-native";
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
  withRepeat,
  cancelAnimation,
  Easing,
  SharedValue,
} from "react-native-reanimated";
import { useIsFocused } from "@react-navigation/native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { colors } from "../constants/theme";
// Earlier standalone builds may receive this screen before the native video module.
let video: typeof import("expo-video") | undefined;
try {
  video = require("expo-video");
} catch {}
function Intro({ engine }: { engine: typeof import("expo-video") }) {
  const { useVideoPlayer, VideoView } = engine;
  const player = useVideoPlayer(
    require("../assets/Brelap-portrait.mp4"),
    (p) => {
      p.muted = true;
      p.play();
    },
  );
  return (
    <VideoView
      player={player}
      surfaceType="textureView"
      nativeControls={false}
      contentFit="contain"
      style={StyleSheet.absoluteFill}
    />
  );
}
const pages = [
  [require("../assets/brelap-icon.png"), "Brelap introduction", ""],
  [
    require("../assets/boulevard.png"),
    "Welcome to Brelap",
    "Meet the people who repair, sell and share the tech you use every day.",
  ],
  [
    require("../assets/fox-repair.webp"),
    "Find a repairer",
    "Choose your device, describe the problem and follow your repair.",
  ],
  [
    require("../assets/workshop.webp"),
    "Inside the workshop",
    "See how technicians bring laptops back to life, one part at a time.",
  ],
  [
    require("../assets/delivery/frame0.png"),
    "Secure delivery",
    "Brelap handles your delivery from pickup to your door.",
  ],
] as const;
const lastPage = pages.length - 1;
// Small, independently decodable rlottie frames for Android.
const frames = [
  require("../assets/delivery/frame0.png"),
  require("../assets/delivery/frame1.png"),
  require("../assets/delivery/frame2.png"),
  require("../assets/delivery/frame3.png"),
  require("../assets/delivery/frame4.png"),
  require("../assets/delivery/frame5.png"),
  require("../assets/delivery/frame6.png"),
  require("../assets/delivery/frame7.png"),
  require("../assets/delivery/frame8.png"),
  require("../assets/delivery/frame9.png"),
  require("../assets/delivery/frame10.png"),
  require("../assets/delivery/frame11.png"),
];
function RiderFrame({
  index,
  phase,
  onLoad,
}: {
  index: number;
  phase: SharedValue<number>;
  onLoad: () => void;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.floor(phase.value) % frames.length === index ? 1 : 0,
  }));
  return (
    <A.Image
      source={frames[index]}
      onLoad={onLoad}
      fadeDuration={0}
      style={[
        StyleSheet.absoluteFillObject,
        { width: "100%", height: "100%" },
        style,
      ]}
    />
  );
}
function SceneLoop({ side, active }: { side: number; active: boolean }) {
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  const [loaded, setLoaded] = useState(0);
  const ready = loaded === (1 << frames.length) - 1;
  useEffect(() => {
    phase.value = 0;
    if (active && ready && !reduced)
      phase.value = withRepeat(
        withTiming(frames.length, { duration: 1000, easing: Easing.linear }),
        -1,
      );
    return () => cancelAnimation(phase);
  }, [active, ready, reduced, phase]);
  return (
    <View
      style={{ width: side, height: (side * 400) / 580, alignSelf: "center" }}
    >
      {frames.map((source, index) => (
        <RiderFrame
          key={source}
          index={index}
          phase={phase}
          onLoad={() => setLoaded((mask) => mask | (1 << index))}
        />
      ))}
    </View>
  );
}
function RepairFox({ active, source }: { active: boolean; source: number }) {
  const reduced = useReducedMotion();
  const beat = useSharedValue(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    beat.value = 0;
    if (active && ready && !reduced)
      beat.value = withRepeat(
        withTiming(4.6, { duration: 4600, easing: Easing.linear }),
        -1,
      );
    return () => cancelAnimation(beat);
  }, [active, ready, reduced, beat]);
  const smiling = useAnimatedStyle(() => ({
    opacity: beat.value >= 0.75 && beat.value < 2.75 ? 1 : 0,
  }));
  const resting = useAnimatedStyle(() => ({
    opacity: beat.value >= 0.75 && beat.value < 2.75 ? 0 : 1,
  }));
  const nod = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          beat.value,
          [0, 0.67, 0.76, 0.93, 1.12, 1.3, 2.6, 2.75, 3, 4.6],
          [0, 3, -5, 1, -3, 0, 0, 3, 0, 0],
        ),
      },
    ],
  }));
  const size = { width: "100%", height: "100%" } as const;
  return (
    <A.View style={[size, nod]}>
      <A.Image
        source={source}
        fadeDuration={0}
        resizeMode="contain"
        style={[size, resting]}
      />
      <A.Image
        source={require("../assets/fox-smile.webp")}
        onLoad={() => setReady(true)}
        fadeDuration={0}
        resizeMode="contain"
        style={[StyleSheet.absoluteFillObject, size, smiling]}
      />
    </A.View>
  );
}
function Scene({
  active,
  i,
  p,
  w,
  h,
  top,
}: {
  active: boolean;
  i: number;
  p: SharedValue<number>;
  w: number;
  h: number;
  top: number;
}) {
  const [art, title, copy] = pages[i];
  const reduced = useReducedMotion();
  const hero = Math.min(h * 0.55, w * 1.1);
  const style = useAnimatedStyle((): import("react-native").ViewStyle => {
    const delta = p.value - i,
      d = Math.abs(delta);
    const t = i === 2 && delta < 0 ? Math.min(1, d * 1.65) : Math.min(1, d);
    return {
      opacity: interpolate(t, [0, 0.6, 1], [1, 0.95, 0], "clamp"),
      zIndex: Math.round((1 - t) * 10),
      transform: reduced
        ? []
        : [
            { perspective: 1200 },
            {
              translateX:
                -delta * w * (i <= 1 || (i === 2 && delta < 0) ? 0.1 : 0.91),
            },
            { translateY: i <= 1 ? -t * h * 0.13 : t * hero * 0.09 },
            { rotateZ: (i <= 1 ? 42 * t : -delta * 12) + "deg" },
            {
              rotateY: (i <= 1 ? -Math.min(88, 115 * t) : -delta * 28) + "deg",
            },
            { rotateX: (i <= 1 ? 28 * t : 22 * t) + "deg" },
            { scale: 1 - 0.46 * t },
          ],
    };
  });
  const copyStyle = useAnimatedStyle(() => {
    const d = p.value - i;
    return {
      opacity: Math.max(0, 1 - Math.abs(d) * (i <= 1 ? 4 : 1.75)),
      transform: [{ translateX: reduced ? 0 : -w * d }],
    };
  });
  const side = Math.floor(Math.min(w, ((hero - top) * 580) / 400));
  const frame = useAnimatedStyle(() => ({
    borderWidth: Math.min(10, Math.abs(p.value - i) * 42),
    borderRadius: Math.min(44, Math.abs(p.value - i) * 170),
  }));
  return (
    <>
      {i === 0 ? (
        <A.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, s.cover, style, frame]}
        >
          {active && !reduced && video ? (
            <Intro engine={video} />
          ) : (
            <Image
              source={art}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
            />
          )}
        </A.View>
      ) : i === 1 ? (
        <A.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            s.cover,
            { backgroundColor: "#B7D5FC" },
            style,
            frame,
          ]}
        >
          <A.View
            style={[
              {
                paddingHorizontal: 34,
                paddingTop: top + Math.max(16, h * 0.085),
                zIndex: 1,
              },
              copyStyle,
            ]}
          >
            <Text
              style={[
                s.title,
                {
                  textAlign: "center",
                  fontSize: Math.min(37, Math.max(24, h * 0.052)),
                },
              ]}
            >
              {"Welcome to\nBrelap"}
            </Text>
            <Text style={[s.copy, { textAlign: "center" }]}>{copy}</Text>
            <View style={{ height: 30 }} />
          </A.View>
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "#B7D5FC",
            }}
          >
            <Image
              source={art}
              resizeMode="stretch"
              fadeDuration={0}
              style={{ width: "100%", height: "100%", maxHeight: w * 0.94 }}
            />
          </View>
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
                justifyContent: "center",
              },
              style,
            ]}
          >
            {i === 4 ? (
              <SceneLoop side={side} active={active} />
            ) : i === 2 ? (
              <RepairFox source={art} active={active} />
            ) : (
              <Image
                source={art}
                resizeMode="cover"
                fadeDuration={0}
                style={{ width: "100%", height: "100%" }}
              />
            )}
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
    hero = Math.min(h * 0.55, w * 1.1);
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
        Math.min(lastPage, origin.value - e.translationX / (w * 0.79)),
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
      go(Math.max(0, Math.min(lastPage, target)));
    })
    .onFinalize((_, ok) => {
      if (!ok) go(Math.round(p.value));
      runOnJS(setTouch)(false);
    });
  useEffect(() => {
    if (touch || reduce || !focused || page === lastPage) return;
    const id = setTimeout(
      () => go(page + 1),
      page === 0 ? 6550 : page === 1 ? 4200 : 4800,
    );
    return () => clearTimeout(id);
  }, [page, touch, reduce, focused]);
  const bg = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      p.value,
      [0, 1, 1.38, 2, 4],
      ["#1178ff", "#B7D5FC", "#B7D5FC", colors.blue, colors.blue],
    ),
  }));
  const foot = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      p.value,
      [0, 1, 1.48, 2],
      ["#1178ff", "#398EFD", colors.card, colors.card],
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
            <Scene
              active={focused && page === i}
              key={i}
              {...{ i, p, w, h, top }}
            />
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
                  page === i ? colors.ink : page <= 1 ? "#A4CCFF" : colors.line,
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
            onPress={() => {
              void Storage.setItem("fixora:onboarded", "1").catch(() => {});
              router.push(i ? "/sign-up" : "/sign-in");
            }}
            style={({ pressed }) => [
              s.btn,
              {
                backgroundColor: i
                  ? colors.ink
                  : page <= 1
                    ? "transparent"
                    : colors.card,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 16,
                color: i ? colors.card : colors.ink,
                fontFamily: "JakartaBold",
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
    backgroundColor: "#1178ff",
    overflow: "hidden",
    borderColor: "#123672",
  },
  title: { fontFamily: "JakartaSemi", letterSpacing: -1.5, color: colors.ink },
  copy: {
    fontFamily: "Jakarta",
    fontSize: 14,
    lineHeight: 20,
    color: "#334866",
    marginTop: 11,
  },
  btn: {
    borderColor: colors.ink,
    borderWidth: 1,
    height: 49,
    flex: 1,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
