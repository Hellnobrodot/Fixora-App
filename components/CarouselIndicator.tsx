import { useEffect, useRef } from "react";
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";

export function CarouselIndicator({
  count,
  index,
  style,
}: {
  count: number;
  index: number;
  style?: StyleProp<ViewStyle>;
}) {
  const activeWidth = useRef(new Animated.Value(0)).current;
  const activeIndex = Math.max(0, Math.min(count - 1, index));
  const visibleCount = Math.min(3, count);
  const start = Math.max(0, Math.min(activeIndex - 1, count - visibleCount));

  useEffect(() => {
    activeWidth.stopAnimation();
    activeWidth.setValue(0);
    Animated.timing(activeWidth, { toValue: 1, duration: 220, useNativeDriver: false }).start();
  }, [activeIndex, activeWidth]);

  if (count < 2) return null;

  return <View pointerEvents="none" style={[styles.container, style]}>
    {start > 0 && <Text style={styles.more}>…</Text>}
    {Array.from({ length: visibleCount }, (_, offset) => start + offset).map(dotIndex => (
      <Animated.View
        key={dotIndex}
        style={[
          styles.dot,
          dotIndex === activeIndex
            ? { width: activeWidth.interpolate({ inputRange: [0, 1], outputRange: [6, 18] }), backgroundColor: "#fff" }
            : styles.inactiveDot,
        ]}
      />
    ))}
    {start + visibleCount < count && <Text style={styles.more}>+{count - start - visibleCount} more</Text>}
  </View>;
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
