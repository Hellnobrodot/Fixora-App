import { usePreferences } from "../data/localPreferences";
import { memo } from "react";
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
  Laptop,
  Bot,
  Sparkles,
  MessageCircle,
  Camera,
  Watch,
} from "lucide-react-native";
const icons = [
  Wrench,
  Cpu,
  Cable,
  Hammer,
  Plug,
  Settings,
  Laptop,
  Bot,
  Sparkles,
  MessageCircle,
  Camera,
  Watch,
  Smartphone,
  Headphones,
  BatteryCharging,
];
export const ChatWallpaper = memo(function ChatWallpaper() {
  const prefs = usePreferences();
  const { width, height } = useWindowDimensions();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: prefs.wallpaper,
          overflow: "hidden",
          borderRadius: 0,
        },
      ]}
    >
      {prefs.pattern &&
        Array.from({ length: Math.ceil(height / 48) }, (_, y) => (
          <View
            key={y}
            style={{
              flexDirection: "row",
              height: 48,
              marginLeft: y % 2 ? -16 : 8,
            }}
          >
            {Array.from({ length: Math.ceil(width / 48) + 1 }, (_, x) => {
              const Icon = icons[(x * 7 + y * 4 + x * y) % icons.length];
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
                    size={25 + ((x + y * 3) % 5) * 5}
                    strokeWidth={1.05}
                    color="#e6dfd3"
                  />
                </View>
              );
            })}
          </View>
        ))}
    </View>
  );
});
