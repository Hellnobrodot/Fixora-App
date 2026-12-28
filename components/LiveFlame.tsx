import {Image} from "./DeviceImage"
import { useEffect, useState, useRef } from "react";
import { View, } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
export type Mood = "idle" | "typing" | "secret" | "waiting" | "happy" | "sad";
export function LiveFlame({
  mood,
  look,
  size,
}: {
  mood: Mood;
  look: number;
  size: number;
}) {
  const [frame, set] = useState(0),
    reduced = useReducedMotion();
  const last = useRef(0);
  useEffect(() => {
    const target = {
      idle: 0,
      typing: 3 + (look % 7),
      secret: 24,
      happy: 14,
      sad: 19,
      waiting: 2,
    }[mood];
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    function show(n: number) {
      if (stopped) return;
      last.current = n;
      set(n);
    }
    if (reduced) {
      show(target);
      return;
    }
    let path: number[] = [];
    if (last.current >= 20 && target !== 24) path = [22, 20, 0];
    if (target === 24) path = last.current === 24 ? [] : [20, 21, 22, 23, 24];
    else if (target === 14) path.push(10, 11, 12, 13, 14);
    else if (target === 19) path.push(15, 16, 17, 18, 19);
    else path.push(target);
    function tick() {
      if (stopped) return;
      if (path.length) {
        show(path.shift()!);
        timer = setTimeout(tick, 55);
      } else if (mood === "idle" || mood === "typing") {
        path = [1, 2, 1, target];
        timer = setTimeout(tick, 2900);
      }
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [mood, look, reduced]);
  return (
    <View style={{ width: size, height: size, overflow: "hidden" }}>
      <Image
        source={require("../assets/flame.webp")}
        fadeDuration={0}
        resizeMode="stretch"
        style={{
          position: "absolute",
          width: size * 5,
          height: size * 5,
          left: -(frame % 5) * size,
          top: -Math.floor(frame / 5) * size,
        }}
      />
    </View>
  );
}
