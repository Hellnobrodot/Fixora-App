import { useState } from "react";
import {
  Modal,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  runOnJS,
  withTiming,
  withSpring,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
function Viewer({
  uri,
  close,
  ratio,
}: {
  uri: string;
  close: () => void;
  ratio: number;
}) {
  const { width, height } = useWindowDimensions();
  const zoom = useSharedValue(1),
    start = useSharedValue(1),
    x = useSharedValue(0),
    y = useSharedValue(0),
    sx = useSharedValue(0),
    sy = useSharedValue(0);
  const w = Math.min(width, height * ratio),
    h = w / ratio;
  const pinch = Gesture.Pinch()
    .onStart(() => {
      start.value = zoom.value;
    })
    .onUpdate((e) => {
      zoom.value = Math.max(1, Math.min(5, start.value * e.scale));
    })
    .onEnd(() => {
      const mx = Math.max(0, (w * zoom.value - width) / 2),
        my = Math.max(0, (h * zoom.value - height) / 2);
      x.value = withTiming(Math.min(mx, Math.max(-mx, x.value)));
      y.value = withTiming(Math.min(my, Math.max(-my, y.value)));
    });
  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      sx.value = x.value;
      sy.value = y.value;
    })
    .onUpdate((e) => {
      if (e.numberOfPointers !== 1) return;
      if (zoom.value <= 1) {
        y.value = e.translationY;
        x.value = e.translationX * 0.22;
        return;
      }
      const mx = Math.max(0, (w * zoom.value - width) / 2),
        my = Math.max(0, (h * zoom.value - height) / 2);
      x.value = Math.min(mx, Math.max(-mx, sx.value + e.translationX));
      y.value = Math.min(my, Math.max(-my, sy.value + e.translationY));
    })
    .onEnd((e) => {
      if (zoom.value > 1) return;
      if (Math.abs(y.value) > height * 0.135 || Math.abs(e.velocityY) > 850) {
        y.value = withTiming(
          y.value < 0 ? -height : height,
          { duration: 155 },
          (finished) => {
            if (finished) runOnJS(close)();
          },
        );
      } else {
        x.value = withSpring(0);
        y.value = withSpring(0);
      }
    });
  const tap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const z = zoom.value > 1 ? 1 : 2.5,
        mx = Math.max(0, (w * z - width) / 2),
        my = Math.max(0, (h * z - height) / 2);
      zoom.value = withTiming(z);
      x.value = withTiming(Math.max(-mx, Math.min(mx, (width / 2 - e.x) * z)));
      y.value = withTiming(Math.max(-my, Math.min(my, (height / 2 - e.y) * z)));
    });
  const style = useAnimatedStyle((): import("react-native").ImageStyle => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: zoom.value },
    ],
  }));
  const bg = useAnimatedStyle(() => ({
    opacity:
      zoom.value > 1 ? 1 : Math.max(0, 1 - (Math.abs(y.value) * 1.8) / height),
  }));
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: "black" }, bg]}
        />
        <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, tap)}>
          <View style={{ flex: 1 }} collapsable={false}>
            <Animated.Image
              resizeMode="contain"
              style={[StyleSheet.absoluteFill, style]}
              source={{ uri }}
            />
          </View>
        </GestureDetector>
        <SafeAreaView
          pointerEvents="box-none"
          style={{ position: "absolute", top: 0, left: 12 }}
        >
          <Pressable
            accessibilityLabel="Close photo"
            hitSlop={12}
            onPress={close}
            style={{
              marginTop: 10,
              padding: 10,
              backgroundColor: "#12121299",
              borderRadius: 25,
            }}
          >
            <Ionicons name="close" color="white" size={25} />
          </Pressable>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}
export function ChatPhoto({ uri, menu }: { uri: string; menu?: () => void }) {
  const [ratio, set] = useState(0.78),
    [open, show] = useState(false);
  const { width, height } = useWindowDimensions();
  const w = Math.min(width * 0.72, 342, height * 0.53 * ratio);
  return (
    <>
      <Pressable
        accessibilityLabel="View photo"
        onPress={() => show(true)}
        delayLongPress={330}
        onLongPress={menu}
      >
        <Image
          source={{ uri }}
          fadeDuration={100}
          onLoad={({ nativeEvent: { source } }) => {
            if (source.width && source.height)
              set(source.width / source.height);
          }}
          resizeMode="contain"
          style={{ width: w, height: w / ratio, borderRadius: 16 }}
        />
      </Pressable>
      {open && <Viewer uri={uri} ratio={ratio} close={() => show(false)} />}
    </>
  );
}
