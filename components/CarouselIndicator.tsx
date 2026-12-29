import { useEffect, useRef } from "react";
import {
  Animated,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";

export function CarouselIndicator({
  count,
  index,
  style,
}: {
  count: number;
  index: number;
  style?: StyleProp<ViewStyle>;
}) {
  const active = Math.max(0, Math.min(count - 1, index));
  const position = useRef(new Animated.Value(active)).current;
  useEffect(() => {
    Animated.timing(position, {
      toValue: active,
      duration: 190,
      useNativeDriver: true,
    }).start();
  }, [active, position]);
  if (count < 2) return null;
  const size = Math.min(5, count);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.container,
        style,
        { width: 20 + size * 12, overflow: "hidden" },
      ]}
    >
      {Array.from({ length: count }, (_, i) => {
        const inputRange = [i - 3, i - 2, i - 1, i, i + 1, i + 2, i + 3];
        return (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              {
                position: "absolute",
                left: 13 + i * 12,
                backgroundColor: "white",
                opacity: position.interpolate({
                  inputRange,
                  outputRange: [0, 0.32, 0.6, 1, 0.6, 0.32, 0],
                  extrapolate: "clamp",
                }),
                transform: [
                  {
                    translateX:
                      count > 5
                        ? position.interpolate({
                            inputRange: [2, count - 3],
                            outputRange: [0, -12 * (count - 5)],
                            extrapolate: "clamp",
                          })
                        : 0,
                  },
                  {
                    scale: position.interpolate({
                      inputRange,
                      outputRange: [0.4, 0.65, 0.9, 1.2, 0.9, 0.65, 0.4],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: "rgba(12,16,22,.58)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 4 },
  inactiveDot: { backgroundColor: "rgba(255,255,255,.52)" },
  more: { color: "#fff", fontSize: 10, fontWeight: "700", marginHorizontal: 1 },
});
