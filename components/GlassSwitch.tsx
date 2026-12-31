import { Switch as NativeSwitch, View, type SwitchProps } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  useReducedMotion,
} from "react-native-reanimated";

// Keep native drag tracking, focus, accessibility and controlled value changes.
export function Switch(props: SwitchProps) {
  const down = useSharedValue(0),
    reduce = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleX: 1 + down.value * 0.065 },
      { scaleY: 1 - down.value * 0.04 },
    ] as const,
  }));
  function press(value: number) {
    if (!reduce && (!props.disabled || value === 0))
      down.value = withSpring(value, {
        stiffness: 410,
        damping: 21,
        mass: 0.65,
      });
  }
  return (
    <Animated.View
      style={style}
      onTouchStart={() => press(1)}
      onTouchEnd={() => press(0)}
      onTouchCancel={() => press(0)}
    >
      <NativeSwitch
        {...props}
        trackColor={{ false: "#d9dce2", true: "#2578f5", ...props.trackColor }}
        thumbColor={props.thumbColor || "#fff"}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: "24%",
          right: "24%",
          top: "21%",
          height: 1,
          borderRadius: 2,
          backgroundColor: "#ffffff66",
        }}
      />
    </Animated.View>
  );
}
