import { useEffect, useRef } from "react";
import { Animated, View, AccessibilityInfo } from "react-native";

export function ContentSkeleton({
  kind = "rows",
  count = 3,
}: {
  kind?: "rows" | "grid" | "detail" | "profile" | "cards";
  count?: number;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    const pulse = Animated.loop(
      Animated.sequence(
        [0.38, 1].map((toValue) =>
          Animated.timing(opacity, {
            toValue,
            duration: 760,
            useNativeDriver: true,
            isInteraction: false,
          }),
        ),
      ),
    );
    function motion(reduce: boolean) {
      if (!mounted) return;
      if (reduce) {
        pulse.stop();
        opacity.setValue(1);
      } else pulse.start();
    }
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      motion,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(motion)
      .catch(() => {});
    return () => {
      mounted = false;
      sub.remove();
      pulse.stop();
    };
  }, [opacity]);
  const fill = "#e9edf2";
  const lines = (
    <View style={{ flex: 1, gap: 10, justifyContent: "center" }}>
      <View
        style={{
          height: 14,
          width: "77%",
          backgroundColor: fill,
          borderRadius: 6,
        }}
      />
      <View
        style={{
          height: 11,
          width: "49%",
          backgroundColor: fill,
          borderRadius: 6,
        }}
      />
    </View>
  );
  const grid = kind === "grid";
  return (
    <Animated.View
      accessible
      accessibilityLabel="Loading content"
      pointerEvents="none"
      style={{
        overflow: "hidden",
        opacity,
        width: "100%",
        padding: 16,
        gap: 18,
      }}
    >
      {kind === "detail" && (
        <View
          style={{
            width: "100%",
            aspectRatio: 1.2,
            borderRadius: 20,
            backgroundColor: fill,
          }}
        />
      )}
      {kind === "profile" && (
        <View
          style={{
            width: "100%",
            height: 102,
            borderRadius: 18,
            backgroundColor: fill,
          }}
        />
      )}
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{ flexDirection: "row", gap: 14, alignItems: "center" }}
        >
          {grid ? (
            [0, 1].map((n) => (
              <View key={n} style={{ flex: 1, gap: 12 }}>
                <View
                  style={{
                    width: "100%",
                    aspectRatio: 1,
                    borderRadius: 16,
                    backgroundColor: fill,
                  }}
                />
                <View style={{ height: 40 }}>{lines}</View>
              </View>
            ))
          ) : kind === "cards" ? (
            <View
              style={{
                height: 84,
                width: "100%",
                backgroundColor: fill,
                borderRadius: 18,
              }}
            />
          ) : (
            <>
              <View
                style={{
                  height: 54,
                  width: 54,
                  borderRadius: kind === "profile" ? 27 : 13,
                  backgroundColor: fill,
                }}
              />
              {lines}
            </>
          )}
        </View>
      ))}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          width: 84,
          backgroundColor: "rgba(255,255,255,.48)",
          transform: [
            {
              translateX: opacity.interpolate({
                inputRange: [0.38, 1],
                outputRange: [-120, 650],
              }),
            },
            { skewX: "-12deg" },
          ],
        }}
      />
    </Animated.View>
  );
}
