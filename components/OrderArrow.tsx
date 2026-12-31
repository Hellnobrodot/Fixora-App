import { useEffect } from "react";
import { ChevronUp } from "lucide-react-native";
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  cancelAnimation,
  useReducedMotion,
} from "react-native-reanimated";
import { useIsFocused } from "@react-navigation/native";

export function OrderArrow({ color = "white" }) {
  const phase = useSharedValue(0),
    focused = useIsFocused(),
    reduce = useReducedMotion();
  useEffect(() => {
    phase.value = 0;
    if (focused && !reduce)
      phase.value = withRepeat(
        withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
    return () => cancelAnimation(phase);
  }, [focused, reduce, phase]);
  const motion = useAnimatedStyle(() => ({
    opacity: 0.78 + 0.22 * phase.value,
    transform: [{ translateY: -6 * phase.value }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ alignSelf: "center" }, motion]}
    >
      <ChevronUp size={23} color={color} />
    </Animated.View>
  );
}
