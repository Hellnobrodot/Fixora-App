import { View, StyleSheet, useWindowDimensions } from "react-native";
import {
  Wrench,
  Hammer,
  Cpu,
  BatteryCharging,
  Smartphone,
  Cable,
  Headphones,
  Plug,
  Settings,
} from "lucide-react-native";
const icons = [
  Wrench,
  Cpu,
  Cable,
  Hammer,
  Plug,
  Settings,
  Smartphone,
  Headphones,
  BatteryCharging,
];
export function ChatWallpaper() {
  const { width, height } = useWindowDimensions();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: "#f5f2e9", overflow: "hidden", borderRadius: 0 },
      ]}
    >
      {Array.from({ length: Math.ceil(height / 48) }, (_, y) => (
        <View
          key={y}
          style={{
            flexDirection: "row",
            height: 48,
            marginLeft: y % 2 ? -16 : 8,
          }}
        >
          {Array.from({ length: Math.ceil(width / 48) + 1 }, (_, x) => {
            const Icon = icons[(x * 5 + y * 2) % icons.length];
            return (
              <View
                key={x}
                style={{
                  width: 48,
                  flexShrink: 0,
                  justifyContent: "center",
                  transform: [
                    { rotate: ((x * 31 + y * 47) % 95) - 45 + "deg" },
                  ],
                }}
              >
                <Icon
                  size={20 + ((x + y) % 4) * 4}
                  strokeWidth={1.25}
                  color="#dedaca"
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
