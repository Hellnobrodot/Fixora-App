import { useEffect, useRef, useState } from "react";
import {
  AppState,
  NativeModules,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { RTCView, mediaDevices, MediaStream } from "react-native-webrtc";

export const looks = {
  original: "Original",
  vintage: "Vintage",
  cross_process: "Cross process",
  strong_contrast: "Contrast",
  lighter: "Daylight",
  smooth: "Soft skin",
  negative: "Negative",
};
export function PostCamera({
  close,
  done,
  video,
}: {
  close: () => void;
  done: (uri: string) => void;
  video: () => void;
}) {
  const [stream, set] = useState<MediaStream>(),
    [front, flip] = useState(false),
    [mode, choose] = useState("original"),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [shot, review] = useState(""),
    [active, enable] = useState(true);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const sub = AppState.addEventListener("change", (s) =>
      enable(s !== "background"),
    );
    return () => {
      alive.current = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (!active || shot) return;
    let disposed = false,
      local: MediaStream | undefined;
    mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: front ? "user" : "environment",
          width: 1280,
          height: 720,
          frameRate: 24,
        },
      })
      .then((s) => {
        if (disposed) {
          s.release();
          return;
        }
        local = s;
        set(s);
      })
      .catch(() => {
        if (!disposed) fail("Camera unavailable. Check camera permissions.");
      });
    return () => {
      disposed = true;
      local?.release();
      set(undefined);
    };
  }, [front, active, shot]);
  useEffect(() => {
    if (stream)
      try {
        stream.getVideoTracks()[0]._setVideoEffect("fixora.camera." + mode);
      } catch {
        fail("Couldn’t start this effect.");
      }
  }, [stream, mode]);
  async function capture() {
    if (!stream || busy) return;
    lock(true);
    fail("");
    try {
      const uri = await NativeModules.FixoraLiveEffects.capture(mode);
      if (alive.current) review(uri);
    } catch {
      if (alive.current) fail("Camera isn’t ready yet. Try again.");
    } finally {
      if (alive.current) lock(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#090e18" }}>
      <View style={s.row}>
        <Pressable hitSlop={14} onPress={close}>
          <Ionicons name="close" color="white" size={27} />
        </Pressable>
        <Text style={s.label}>{shot ? "Preview" : "Create photo"}</Text>
        <Pressable
          disabled={busy || !!shot}
          hitSlop={12}
          onPress={() => flip(!front)}
        >
          <Ionicons
            name="camera-reverse-outline"
            size={28}
            color={shot ? "transparent" : "white"}
          />
        </Pressable>
      </View>
      <View
        style={{
          flex: 1,
          borderRadius: 26,
          overflow: "hidden",
          backgroundColor: "black",
        }}
      >
        {shot ? (
          <Image
            source={{ uri: shot }}
            style={{ flex: 1 }}
            resizeMode="contain"
          />
        ) : (
          stream && (
            <RTCView
              style={{ flex: 1 }}
              streamURL={stream.toURL()}
              objectFit="contain"
              mirror={front}
            />
          )
        )}
      </View>
      {!!error && <Text style={{ ...s.label, padding: 12 }}>{error}</Text>}
      {shot ? (
        <View style={s.row}>
          <Pressable onPress={() => review("")}>
            <Text style={s.label}>Retake</Text>
          </Pressable>
          <Pressable
            onPress={() => done(shot)}
            style={[s.chip, { backgroundColor: "#2474ef" }]}
          >
            <Text style={s.label}>Use photo</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ padding: 16, gap: 9 }}
          >
            {Object.entries(looks).map(([key, label]) => (
              <Pressable
                key={key}
                disabled={busy}
                onPress={() => choose(key)}
                style={[s.chip, mode === key && { backgroundColor: "#2474ef" }]}
              >
                <Text style={s.label}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={s.row}>
            <Pressable disabled={busy} onPress={video}>
              <Text style={s.label}>Video</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Capture photo"
              disabled={!stream || busy}
              onPress={capture}
              style={{
                borderWidth: 3,
                borderColor: "white",
                borderRadius: 40,
                padding: 4,
              }}
            >
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 30,
                  backgroundColor: busy ? "#526683" : "white",
                }}
              />
            </Pressable>
            <Text style={s.label}>Photo</Text>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 19,
  },
  label: { color: "white", fontFamily: "JakartaBold", fontSize: 14 },
  chip: {
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 17,
    backgroundColor: "#252b37",
  },
});
