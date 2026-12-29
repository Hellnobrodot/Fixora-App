import { Modal, Pressable, Text, Animated, View } from "react-native";
import { BlurView } from "expo-blur";
import { useState, useRef } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
export function ShopMenu() {
  const [visible, set] = useState(false),
    x = useRef(new Animated.Value(500)).current,
    router = useRouter();
  function close(path?: string) {
    Animated.timing(x, {
      toValue: 500,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      set(false);
      if (path) router.push(path as never);
    });
  }
  return (
    <>
      <Pressable
        onPress={() => set(true)}
        accessibilityLabel="Shop menu"
        style={{ padding: 7 }}
      >
        <Ionicons name="menu" size={28} />
      </Pressable>
      <Modal
        transparent
        visible={visible}
        onShow={() =>
          Animated.spring(x, {
            toValue: 0,
            overshootClamping: true,
            useNativeDriver: true,
          }).start()
        }
        onRequestClose={() => close()}
      >
        <BlurView
          intensity={22}
          style={{ flex: 1, backgroundColor: "#0004", flexDirection: "row" }}
        >
          <Pressable style={{ flex: 1 }} onPress={() => close()} />
          <Animated.View
            style={{
              transform: [{ translateX: x }],
              backgroundColor: "white",
              width: "54%",
              paddingTop: 58,
              borderTopLeftRadius: 24,
              borderBottomLeftRadius: 24,
            }}
          >
            {[
              ["Vendor orders", "/vendor-orders", "cube-outline"],
              ["Analytics", "/business?tab=Shop", "stats-chart-outline"],
              ["Services", "/services-manage", "construct-outline"],
              ["Courses", "/learn", "school-outline"],
              ["Boosts", "/boost", "megaphone-outline"],
            ].map(([title, path, icon]) => (
              <Pressable
                key={path}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? "#eee" : "white",
                  padding: 16,
                  flexDirection: "row",
                  gap: 10,
                })}
                onPress={() => close(path)}
              >
                <Ionicons name={icon as any} size={20} />
                <Text style={{ fontFamily: "JakartaSemi", flex: 1 }}>
                  {title}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
        </BlurView>
      </Modal>
    </>
  );
}
