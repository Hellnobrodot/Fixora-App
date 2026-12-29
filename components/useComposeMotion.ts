import { useEffect, useRef, useState } from "react";
import { Animated, Easing, type NativeScrollEvent } from "react-native";

// Track distance from the last turning point so slow drags count and bounce doesn't.
export function useComposeMotion() {
  const opacity = useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = useState(true);
  const shown = useRef(true),
    anchor = useRef(0);
  useEffect(() => () => opacity.stopAnimation(), [opacity]);
  function follow({
    contentOffset,
    contentSize,
    layoutMeasurement,
  }: NativeScrollEvent) {
    const end = Math.max(0, contentSize.height - layoutMeasurement.height);
    const y = Math.max(0, Math.min(end, contentOffset.y));
    const want = shown.current;
    anchor.current = want
      ? Math.min(anchor.current, y)
      : Math.max(anchor.current, y);
    const next =
      y <= 10 || (want ? y - anchor.current < 22 : anchor.current - y >= 12);
    if (want === next) return;
    shown.current = next;
    anchor.current = y;
    setVisible(next);
    opacity.stopAnimation();
    Animated.timing(opacity, {
      toValue: next ? 1 : 0,
      duration: next ? 310 : 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }
  return {
    visible,
    opacity,
    follow,
    style: {
      opacity,
      transform: [
        {
          translateY: opacity.interpolate({
            inputRange: [0, 1],
            outputRange: [18, 0],
          }),
        },
      ],
    },
  };
}
