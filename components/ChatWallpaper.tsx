import { View, StyleSheet } from "react-native";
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
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: "#f5f2e9", overflow: "hidden", borderRadius: 16 },
      ]}
    >
      {Array.from({ length: 13 }, (_, y) => (
        <View
          key={y}
          style={{
            flexDirection: "row",
            height: 64,
            marginLeft: y % 2 ? -16 : 8,
          }}
        >
          {Array.from({ length: 12 }, (_, x) => {
            const Icon = icons[(x * 5 + y * 2) % icons.length];
            return (
              <View
                key={x}
                style={{
                  width: 62,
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
