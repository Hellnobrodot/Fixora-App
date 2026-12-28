import { useEffect } from "react";
import { View } from "react-native";
import A, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  cancelAnimation,
  useReducedMotion,
} from "react-native-reanimated";
import { useContext } from "react";
import { NavigationContext } from "@react-navigation/native";
import { useState } from "react";
const scenes = {
  blocked: require("../assets/scenes/blocked.webp"),
  followers: require("../assets/scenes/followers.webp"),
  following: require("../assets/scenes/following.webp"),
  orders: require("../assets/scenes/orders.webp"),
  learning: require("../assets/scenes/learning.webp"),
  alerts: require("../assets/scenes/alerts.webp"),
  repair: require("../assets/scenes/repair.webp"),
  posts: require("../assets/scenes/posts.webp"),
  shop: require("../assets/scenes/shop.webp"),
  services: require("../assets/scenes/services.webp"),
  classes: require("../assets/scenes/classes.webp"),
  requests: require("../assets/scenes/requests.webp"),
  search: require("../assets/scenes/search.webp"),
  manage: require("../assets/scenes/manage.webp"),

  basket: require("../assets/scenes/basket.webp"),
  saved: require("../assets/scenes/saved.webp"),
  offline: require("../assets/scenes/offline.webp"),
  chat: require("../assets/scenes/chat.webp"),
};
// Compact 4x3 frame sheets rendered by design/empty.py and design/members.py.
export function Scene({
  name,
  width = 174,
}: {
  name: keyof typeof scenes;
  width?: number;
}) {
  const nav = useContext(NavigationContext);
  const [focused, focus] = useState(nav?.isFocused() ?? true);
  useEffect(() => {
    if (!nav) return;
    const on = nav.addListener("focus", () => focus(true)),
      off = nav.addListener("blur", () => focus(false));
    return () => {
      on();
      off();
    };
  }, [nav]);
  const phase = useSharedValue(0),
    reduced = useReducedMotion(),
    height = Math.round((width * 200) / 290);
  useEffect(() => {
    if (focused && !reduced)
      phase.value = withRepeat(
        withTiming(12, { duration: 1550, easing: Easing.linear }),
        -1,
      );
    else phase.value = 0;
    return () => cancelAnimation(phase);
  }, [focused, reduced, phase]);
  const style = useAnimatedStyle((): import("react-native").ImageStyle => {
    const n = Math.floor(phase.value) % 12;
    return {
      transform: [
        { translateX: -width * (n % 4) },
        { translateY: -height * Math.floor(n / 4) },
      ],
    };
  });
  return (
    <View
      style={{
        width,
        height,
        alignSelf: "center",
        overflow: "hidden",
        marginVertical: 12,
      }}
    >
      <A.Image
        source={scenes[name]}
        resizeMode="stretch"
        fadeDuration={0}
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: 4 * width,
            height: 3 * height,
          },
          style,
        ]}
      />
    </View>
  );
}
