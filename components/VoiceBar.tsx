import { Dialog as Alert } from "./Dialogs";
import { encodePeaks } from "../data/waveform";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { colors } from "../constants/theme";

type Props = {
  group?: boolean;
  onSend: (uri: string, peaks: string) => Promise<void>;
  busy: boolean;
  children: React.ReactNode;
  typing: boolean;
  onStart: () => void;
  onSubmit: () => void;
};

type Phase = "idle" | "held" | "locked" | "finishing";
type Session = {
  ready?: Promise<void>;
  prepared: boolean;
  started: boolean;
  audioMode: boolean;
  finishing: boolean;
  cancelled: boolean;
};
const HOLD = 275;
const LOCK = 64;
const CANCEL = 90;

function Levels({
  recorder,
  levels,
}: {
  levels: React.MutableRefObject<number[]>;
  recorder: ReturnType<typeof useAudioRecorder>;
}) {
  const [samples, setSamples] = useState<number[]>([]);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      const status = recorder.getStatus();
      if (!status.isRecording) return;
      setSeconds(Math.floor(status.durationMillis / 1000));
      if (status.metering == null) return;
      // Map the useful speech range (-60 to 0 dBFS) to the bar height.
      const height =
        3 +
        Math.round(23 * Math.max(0, Math.min(1, (status.metering + 60) / 60)));
      levels.current.push(height);
      setSamples((prev) => [height, ...prev.slice(0, 69)]);
    }, 80);
    return () => clearInterval(id);
  }, [recorder]);
  return (
    <>
      <View style={s.dot} />
      <Text style={s.clock}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </Text>
      <View style={s.wave} accessible={false}>
        {samples.map((height, i) => (
          <View key={i} style={[s.bar, { height }]} />
        ))}
      </View>
    </>
  );
}

// Keep the same responder mounted as the mic changes into the send button.
export function VoiceBar({
  group = false,
  onSend,
  busy,
  children,
  typing,
  onStart,
  onSubmit,
}: Props) {
  const levels = useRef<number[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [drag, setDrag] = useState({ up: 0, left: 0 });
  const [recording, setRecording] = useState(false);
  const current = useRef<Session | null>(null);
  const touch = useRef<{
    x: number;
    y: number;
    action: "mic" | "hold" | "send" | "text";
  } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const focused = useIsFocused();
  const recorder = useAudioRecorder(
    {
      ...RecordingPresets.HIGH_QUALITY,
      isMeteringEnabled: true,
    },
    (status) => {
      if (status.hasError && current.current && !current.current.finishing) {
        void finish(false);
        Alert.alert(
          "Recording interrupted",
          status.error || "Please try again.",
        );
      }
    },
  );

  function clearTouch() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    touch.current = null;
  }

  async function finish(send: boolean) {
    clearTouch();
    const session = current.current;
    if (!session) return;
    if (!send) session.cancelled = true;
    if (session.finishing) return;
    session.finishing = true;
    if (mounted.current) setPhase("finishing");
    let uri: string | null = null;
    try {
      // Release or cancellation can arrive during the native permission prompt.
      try {
        await session.ready;
        if (session.prepared) {
          await recorder.stop();
          if (session.started) uri = recorder.uri;
        }
      } finally {
        if (session.audioMode)
          await setAudioModeAsync({ allowsRecording: false });
      }
      if (send && !session.cancelled && mounted.current) {
        if (uri) await onSend(uri, encodePeaks(levels.current));
        else
          Alert.alert(
            "Recording too short",
            "Wait for the timer before releasing the microphone.",
          );
      }
    } catch (error) {
      if (mounted.current && !session.cancelled)
        Alert.alert(
          "Voice message failed",
          error instanceof Error ? error.message : "Please try again.",
        );
    } finally {
      current.current = null;
      if (mounted.current) {
        setRecording(false);
        setPhase("idle");
      }
    }
  }

  function start(mode: "held" | "locked") {
    if (current.current || busy || typing || !focused) return;
    const session: Session = {
      prepared: false,
      started: false,
      audioMode: false,
      finishing: false,
      cancelled: false,
    };
    levels.current = [];
    current.current = session;
    setDrag({ up: 0, left: 0 });
    setPhase(mode);
    onStart();
    session.ready = (async () => {
      const prior = await AudioModule.getRecordingPermissionsAsync();
      const permission = prior.granted
        ? prior
        : await AudioModule.requestRecordingPermissionsAsync();
      if (session.finishing) return;
      if (!mounted.current || AppState.currentState === "background")
        throw Error("Reopen chat to record.");
      if (!permission.granted)
        throw new Error("Allow microphone access to record a voice message.");
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      session.audioMode = true;
      if (session.finishing) return;
      await recorder.prepareToRecordAsync();
      session.prepared = true;
      if (session.finishing) return;
      recorder.record();
      session.started = true;
      setRecording(true);
    })();
    session.ready.catch((error) => {
      if (!session.finishing) {
        Alert.alert(
          "Cannot record",
          error.message || "Check microphone access.",
        );
        void finish(false);
      }
    });
  }

  useEffect(() => {
    mounted.current = true;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && current.current?.started)
        void finish(false);
    });
    return () => {
      mounted.current = false;
      sub.remove();
      void finish(false);
    };
  }, []);
  useEffect(() => {
    if (!focused && current.current?.started) void finish(false);
  }, [focused]);

  function grant({ nativeEvent: e }: GestureResponderEvent) {
    clearTouch();
    touch.current = {
      x: e.pageX,
      y: e.pageY,
      action: current.current ? "send" : typing ? "text" : "mic",
    };
    if (touch.current.action === "mic") {
      timer.current = setTimeout(() => {
        if (touch.current?.action !== "mic") return;
        touch.current.action = "hold";
        start("held");
      }, HOLD);
    }
  }

  function move({ nativeEvent: e }: GestureResponderEvent) {
    const press = touch.current;
    if (!press) return;
    const up = Math.max(0, press.y - e.pageY);
    const left = Math.max(0, press.x - e.pageX);
    // A deliberate upward flick may cross the lock target before the hold timer.
    if (press.action === "mic" && up > 18 && up > left) {
      press.action = "hold";
      start("held");
    }
    if (press.action !== "hold") {
      if (Math.abs(e.pageX - press.x) > 40 || Math.abs(e.pageY - press.y) > 40)
        clearTouch();
      return;
    }
    if (left >= CANCEL) void finish(false);
    else if (up >= LOCK) {
      clearTouch();
      setPhase("locked");
    } else setDrag({ up, left });
  }

  function release() {
    const action = touch.current?.action;
    clearTouch();
    if (
      action === "hold" &&
      current.current &&
      (!current.current.started || recorder.getStatus().durationMillis < 300)
    )
      setPhase("locked");
    else if (action === "hold" || action === "send") void finish(!busy);
    else if (action === "mic") start("locked");
    else if (action === "text" && typing && !busy) onSubmit();
  }

  const held = phase === "held";
  const locked = phase === "locked";
  const disabled = busy || phase === "finishing" || (locked && !recording);
  return (
    <View
      style={[
        s.row,
        group && {
          alignItems: "flex-end",
          borderRadius: 26,
          backgroundColor: "white",
          margin: 6,
          padding: 10,
        },
      ]}
    >
      {phase === "idle" ? (
        children
      ) : (
        <View style={s.pill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discard recording"
            disabled={phase === "finishing"}
            onPress={() => void finish(false)}
            style={s.trash}
          >
            <Ionicons name="trash-outline" size={22} color={colors.accent} />
          </Pressable>
          {recording ? (
            <Levels recorder={recorder} levels={levels} />
          ) : (
            <ActivityIndicator color={colors.blue} />
          )}
          {held && (
            <Text
              numberOfLines={1}
              style={[s.hint, { opacity: 1 - drag.left / CANCEL }]}
            >
              ‹ Slide to cancel
            </Text>
          )}
        </View>
      )}
      <View style={s.anchor}>
        {held && (
          <View
            pointerEvents="none"
            style={[s.lock, { bottom: 60 + drag.up * 0.3 }]}
          >
            <Ionicons name="lock-closed" size={18} color={colors.blue} />
            <Ionicons name="chevron-up" size={20} color={colors.muted} />
          </View>
        )}
        <View
          accessible
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          accessibilityLabel={
            locked
              ? "Send recording"
              : typing
                ? "Send message"
                : "Record voice message"
          }
          accessibilityHint={
            !typing && phase === "idle"
              ? "Tap for hands-free recording or hold and slide up to lock"
              : undefined
          }
          onAccessibilityTap={() => {
            if (disabled || held) return;
            if (locked) void finish(true);
            else if (typing) onSubmit();
            else start("locked");
          }}
          onStartShouldSetResponder={() => !disabled && !held}
          onResponderGrant={grant}
          onResponderMove={move}
          onResponderRelease={release}
          onResponderTerminationRequest={() => false}
          onResponderTerminate={() => {
            if (
              touch.current?.action === "hold" &&
              current.current &&
              !current.current.started
            ) {
              clearTouch();
              setPhase("locked");
            } else if (touch.current?.action === "hold") void finish(false);
            else clearTouch();
          }}
          style={[
            s.button,
            group && { backgroundColor: "#156046" },
            disabled && { opacity: 0.6 },
          ]}
        >
          {phase === "finishing" ? (
            <ActivityIndicator color="white" />
          ) : (
            <View
              pointerEvents="none"
              style={
                held && {
                  transform: [
                    { translateY: -drag.up * 0.18 },
                    { translateX: -drag.left * 0.13 },
                  ],
                }
              }
            >
              <Ionicons
                name={locked || typing ? "send" : "mic"}
                size={22}
                color="white"
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 9, padding: 8 },
  pill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "white",
    borderRadius: 25,
    minHeight: 48,
    paddingRight: 13,
    gap: 6,
  },
  trash: {
    width: 42,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  clock: { fontVariant: ["tabular-nums"], color: colors.ink },
  wave: {
    flex: 1,
    overflow: "hidden",
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 2,
    height: 30,
  },
  bar: { width: 3, borderRadius: 2, backgroundColor: colors.blue },
  hint: { color: colors.muted, fontSize: 12, maxWidth: "45%" },
  anchor: { width: 48, height: 48 },
  button: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    backgroundColor: colors.blue,
  },
  lock: {
    position: "absolute",
    left: 4,
    width: 40,
    height: 64,
    borderRadius: 22,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    elevation: 3,
  },
});
