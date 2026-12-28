import { useState, useRef } from "react";
import { Pressable } from "./TouchFeedback";
import { View, TextInput, Animated } from "react-native";
import Motion, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  interpolate,
  type SharedValue,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { colors } from "../constants/theme";
import { FilledIcon } from "./FilledIcon";

export function Ink({
  x,
  width,
  count,
}: {
  x: Animated.Value;
  width: number;
  count: number;
}) {
  const step = width / count;
  const inputRange = Array.from(
    { length: count * 2 - 1 },
    (_, i) => (i * width) / 2,
  );
  const interp = (fn: (i: number) => number) =>
    x.interpolate({
      inputRange,
      outputRange: inputRange.map((_, i) => fn(i)),
      extrapolate: "clamp",
    });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        bottom: 0,
        left: step * 0.21,
        width: step * 0.58,
        height: 3,
        borderRadius: 4,
        backgroundColor: colors.blue,
        transform: [
          { translateX: interp((i) => (step * i) / 2) },
          { scaleX: interp((i) => (i % 2 ? 1.75 : 1)) },
        ],
      }}
    />
  );
}
function Page({
  i,
  p,
  width,
  children,
}: {
  i: number;
  p: SharedValue<number>;
  width: number;
  children: React.ReactNode;
}) {
  const [h, set] = useState(360);
  const style = useAnimatedStyle(() => ({
    height: h * Math.max(0, Math.min(1, (1 - Math.abs(p.value - i)) * 2)),
    opacity: interpolate(Math.abs(p.value - i), [0, 1], [1, 0.65], "clamp"),
  }));
  return (
    <Motion.View style={[{ width, overflow: "hidden" }, style]}>
      <View
        onLayout={(e) => set(Math.ceil(e.nativeEvent.layout.height))}
        style={{ position: "absolute", top: 0, width }}
      >
        {children}
      </View>
    </Motion.View>
  );
}
export function SwipeProducts({
  labels,
  width,
  children,
}: {
  labels: string[];
  width: number;
  children: React.ReactNode[];
}) {
  const p = useSharedValue(0),
    start = useSharedValue(0),
    n = labels.length,
    step = Math.min(144, width * 0.46);
  const snap = (i: number) => {
    "worklet";
    p.value = withTiming(Math.max(0, Math.min(n - 1, i)), {
      duration: 360,
      easing: Easing.out(Easing.cubic),
    });
  };
  const gesture = (unit: number) =>
    Gesture.Pan()
      .activeOffsetX([-7, 7])
      .failOffsetY([-10, 10])
      .onStart(() => {
        start.value = p.value;
        p.value = start.value;
      })
      .onUpdate((e) => {
        p.value = Math.min(
          n - 1,
          Math.max(0, start.value - e.translationX / unit),
        );
      })
      .onFinalize((e, ok) => {
        if (ok)
          snap(
            Math.round(
              p.value -
                Math.max(-0.4, Math.min(0.4, (e.velocityX / unit) * 0.12)),
            ),
          );
        else if (p.value % 1) snap(Math.round(p.value));
      });
  const row = useAnimatedStyle(() => ({
    transform: [{ translateX: -p.value * width }],
  }));
  const strip = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: -Math.max(
          0,
          Math.min(n * step - width, p.value * step - (width - step) / 2),
        ),
      },
    ],
  }));
  const ink = useAnimatedStyle((): import("react-native").ViewStyle => ({
    width: step - 10 + step * 0.48 * Math.sin(Math.PI * (p.value % 1)),
    left: 5 + p.value * step - step * 0.24 * Math.sin(Math.PI * (p.value % 1)),
  }));
  return (
    <View style={{ overflow: "hidden" }}>
      <GestureDetector gesture={gesture(step)}>
        <Motion.View
          style={[
            { flexDirection: "row", width: n * step, marginVertical: 16 },
            strip,
          ]}
        >
          <Motion.View
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                left: 5,
                top: 0,
                width: step - 10,
                height: 46,
                borderRadius: 23,
                backgroundColor: colors.blue,
              },
              ink,
            ]}
          />
          {labels.map((label, i) => (
            <Brand
              key={label}
              {...{ label, i, p, step }}
              press={() => snap(i)}
            />
          ))}
        </Motion.View>
      </GestureDetector>
      <GestureDetector gesture={gesture(width)}>
        <Motion.View
          style={[
            {
              flexDirection: "row",
              alignItems: "flex-start",
              width: width * n,
            },
            row,
          ]}
        >
          {children.map((child, i) => (
            <Page key={labels[i]} {...{ width, i, p }}>
              {child}
            </Page>
          ))}
        </Motion.View>
      </GestureDetector>
    </View>
  );
}
function Brand({
  label,
  i,
  p,
  step,
  press,
}: {
  label: string;
  i: number;
  p: SharedValue<number>;
  step: number;
  press: () => void;
}) {
  const style = useAnimatedStyle(() => ({
    color: Math.abs(p.value - i) < 0.64 ? "white" : colors.ink,
  }));
  return (
    <Pressable
      accessibilityRole="tab"
      onPress={press}
      style={{
        width: step,
        height: 46,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 10,
      }}
    >
      <Motion.Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[{ fontFamily: "JakartaBold", fontSize: 15 }, style]}
      >
        {label}
      </Motion.Text>
    </Pressable>
  );
}
export function Search({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (s: string) => void;
  placeholder: string;
}) {
  const [open, set] = useState(false),
    field = useRef<TextInput>(null),
    p = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    width: (12 + 88 * p.value + "%") as `${number}%`,
  }));
  function toggle() {
    if (open) {
      change("");
      field.current?.blur();
    } else requestAnimationFrame(() => field.current?.focus());
    set(!open);
    p.value = withTiming(open ? 0 : 1, { duration: 320 });
  }
  return (
    <Motion.View
      style={[
        {
          alignSelf: "flex-end",
          minWidth: 46,
          height: 46,
          borderRadius: 23,
          backgroundColor: colors.soft,
          flexDirection: "row",
          alignItems: "center",
          overflow: "hidden",
          marginVertical: 10,
        },
        style,
      ]}
    >
      <Pressable
        accessibilityLabel={open ? "Close search" : placeholder}
        onPress={toggle}
        style={{
          width: 46,
          height: 46,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <FilledIcon
          name={open ? "close" : "search"}
          size={21}
          color={colors.ink}
        />
      </Pressable>
      {open && (
        <TextInput
          ref={field}
          autoFocus
          placeholder={placeholder}
          value={value}
          onChangeText={change}
          returnKeyType="search"
          style={{
            flex: 1,
            fontFamily: "JakartaSemi",
            fontSize: 15,
            paddingRight: 16,
          }}
        />
      )}
    </Motion.View>
  );
}
