import { View, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  FadeInDown,
} from "react-native-reanimated";
import { useEffect } from "react";
function Ring({ offset }: { offset: number }) {
  const wave = useSharedValue(0);
  useEffect(() => {
    wave.value = withRepeat(
      withTiming(1, { duration: 1800, easing: Easing.linear }),
      -1,
    );
  }, []);
  const style = useAnimatedStyle(() => {
    const p = (wave.value + offset) % 1;
    return { opacity: (1 - p) * 0.65, transform: [{ scale: 0.23 + p * 0.77 }] };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          width: 164,
          height: 164,
          borderRadius: 82,
          borderWidth: 2,
          borderColor: "#3976ee",
          backgroundColor: "#dceaff",
        },
        style,
      ]}
    />
  );
}
export function WorkshopSearch() {
  return (
    <Animated.View
      entering={FadeInDown.duration(240)}
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        paddingBottom: 64,
      }}
    >
      <View
        style={{
          width: 180,
          height: 180,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {[0, 0.33, 0.66].map((offset) => (
          <Ring key={offset} offset={offset} />
        ))}
        <Ionicons name="location" size={48} color="#2364ed" />
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: "#122544", fontSize: 20, fontFamily: "JakartaBold" }}
      >
        Finding repairers
      </Text>
      <Text
        style={{
          marginTop: 7,
          color: "#526583",
          fontSize: 15,
          fontFamily: "JakartaSemi",
        }}
      >
        Checking nearby service areas…
      </Text>
    </Animated.View>
  );
}
