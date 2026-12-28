import {Dialog as Alert} from "./Dialogs"
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  BackHandler,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import InCallManager from "react-native-incall-manager";
import {
  MediaStream,
  mediaDevices,
  RTCPeerConnection,
  RTCIceCandidate,
  RTCView,
} from "react-native-webrtc";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";

type Props = {
  room: string;
  caller: boolean;
  video: boolean;
  finish: () => void;
};
type Candidate = ReturnType<RTCIceCandidate["toJSON"]>;
// v124 references a private event-target-shim subpath that Expo's
// bundler resolution cannot see. Describe only the native events used here.
type PeerEvents = {
  icecandidate: { candidate: RTCIceCandidate | null };
  track: { track: { kind: string } | null; streams: MediaStream[] };
  connectionstatechange: unknown;
};
type NativePeer = RTCPeerConnection & {
  addEventListener<K extends keyof PeerEvents>(
    name: K,
    listener: (event: PeerEvents[K]) => void,
  ): void;
};
type Signal =
  | { type: "offer" | "answer"; sdp: string }
  | { type: "ice"; candidate: Candidate }
  | { type: "bye" }
  | { type: "camera"; enabled: boolean };
type Row = { id: number; payload_out: Signal };
type Server = {
  urls: string | string[];
  username?: string;
  credential?: string;
};
const stun: Server[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

async function servers() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      supabase.functions.invoke("call-ice"),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 3500);
      }),
    ]);
    const list = result?.data?.iceServers;
    if (!result?.error && Array.isArray(list)) {
      const valid = list.filter((entry: Server) => {
        const urls = Array.isArray(entry?.urls) ? entry.urls : [entry?.urls];
        return (
          urls.length > 0 &&
          urls.every(
            (url) =>
              typeof url === "string" && /^(stun|turn|turns):\S+$/i.test(url),
          )
        );
      });
      if (valid.length) return [...stun, ...valid];
    }
  } catch {
    /* Relay service is optional. */
  } finally {
    clearTimeout(timer);
  }
  return stun;
}

async function permissions(video: boolean) {
  if (Platform.OS !== "android") return true;
  const { RECORD_AUDIO, CAMERA } = PermissionsAndroid.PERMISSIONS;
  const required = video ? [RECORD_AUDIO, CAMERA] : [RECORD_AUDIO];
  const grants = await PermissionsAndroid.requestMultiple(required);
  return required.every(
    (key) => grants[key] === PermissionsAndroid.RESULTS.GRANTED,
  );
}

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
  stream.release();
}

function Action({
  icon,
  label,
  press,
  active = false,
  end = false,
  disabled = false,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  press: () => void;
  active?: boolean;
  end?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        s.action,
        { opacity: disabled ? 0.38 : pressed ? 0.66 : 1 },
      ]}
    >
      <View style={[s.circle, active && s.active, end && s.end]}>
        <Ionicons
          name={icon}
          size={24}
          color={active ? "#10182b" : "white"}
          style={end ? { transform: [{ rotate: "135deg" }] } : undefined}
        />
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={s.label}>
        {label}
      </Text>
    </Pressable>
  );
}

export function NativeMedia({ room, caller, video, finish }: Props) {
  const insets = useSafeAreaInsets();
  const done = useRef(finish);
  done.current = finish;
  const hang = useRef(() => done.current());
  const send = useRef<(message: Signal) => void>(() => {});
  const [local, setLocal] = useState<MediaStream>();
  const [remote, setRemote] = useState<string>();
  const [showRemote, setShowRemote] = useState(true);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(video);
  const [camera, setCamera] = useState(video);
  const [front, setFront] = useState(true);
  const [status, setStatus] = useState("Preparing call…");
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    let closed = false,
      started = false,
      connected = false;
    let pc: RTCPeerConnection | undefined, stream: MediaStream | undefined;
    let poll: ReturnType<typeof setTimeout> | undefined,
      deadline: ReturnType<typeof setTimeout> | undefined;
    let clock: ReturnType<typeof setInterval> | undefined;
    let cursor = 0,
      failures = 0,
      running = false;
    const side = caller ? "caller" : "callee";
    const outgoing: Signal[] = [];
    const early: Candidate[] = [];
    const observed = new Set<string>();
    let pending: AbortController | undefined;
    setLocal(undefined);
    setRemote(undefined);
    setMuted(false);
    setSpeaker(video);
    setCamera(video);
    setFront(true);
    setShowRemote(true);
    setStatus("Preparing call…");
    setElapsed(0);

    async function exchange(payload: Signal | null) {
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const { data, error } = await supabase
          .rpc("fixora_signal", { room, side, payload, after_id: cursor })
          .abortSignal(controller.signal);
        if (error) throw error;
        return (data || []) as Row[];
      } finally {
        clearTimeout(timeout);
        if (pending === controller) pending = undefined;
      }
    }
    function stop(notify: boolean, leave: boolean, message?: string) {
      if (closed) return;
      closed = true;
      clearTimeout(poll);
      clearTimeout(deadline);
      clearInterval(clock);
      pending?.abort();
      if (notify) void exchange({ type: "bye" }).catch(() => {});
      try {
        pc?.close();
      } catch {}
      try {
        if (stream) release(stream);
      } catch {}
      if (started) {
        try {
          InCallManager.setKeepScreenOn(false);
        } catch {}
        try {
          InCallManager.stop();
        } catch {}
      }
      if (message) Alert.alert("Fixora call", message);
      if (leave) done.current();
    }
    hang.current = () => stop(true, true);
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      hang.current();
      return true;
    });
    const fail = () =>
      stop(
        true,
        true,
        "The call couldn’t connect. Check your network and try again.",
      );
    function enqueue(message: Signal) {
      if (closed) return;
      outgoing.push(message);
      if (!running) {
        clearTimeout(poll);
        poll = setTimeout(pump, 0);
      }
    }
    send.current = enqueue;
    async function describe(peer: RTCPeerConnection, type: "offer" | "answer") {
      const description =
        type === "offer" ? await peer.createOffer() : await peer.createAnswer();
      if (closed) return;
      await peer.setLocalDescription(description);
      if (!closed) enqueue({ type, sdp: description.sdp });
    }
    async function receive(peer: RTCPeerConnection, msg: Signal) {
      if (msg.type === "bye") {
        stop(false, true);
        return;
      }
      if (msg.type === "camera") {
        setShowRemote(msg.enabled);
        return;
      }
      if (msg.type === "ice") {
        const key = JSON.stringify(msg.candidate);
        if (observed.has(key)) return;
        observed.add(key);
        if (!peer.remoteDescription) early.push(msg.candidate);
        else await peer.addIceCandidate(new RTCIceCandidate(msg.candidate));
        return;
      }
      if (peer.remoteDescription || msg.type !== (caller ? "answer" : "offer"))
        return;
      await peer.setRemoteDescription({ type: msg.type, sdp: msg.sdp });
      if (closed) return;
      for (const ice of early) {
        if (closed) return;
        await peer.addIceCandidate(new RTCIceCandidate(ice));
      }
      early.length = 0;
      if (!caller && !closed) await describe(peer, "answer");
    }
    // A send also returns incoming rows. Only this worker advances the cursor.
    async function pump() {
      if (closed || running || !pc) return;
      running = true;
      let delay = 0;
      try {
        const payload = outgoing[0] ?? null;
        let rows: Row[];
        try {
          rows = await exchange(payload);
        } catch {
          if (!closed && ++failures >= 5) fail();
          delay = Math.min(4000, 400 * 2 ** failures);
          return;
        }
        if (closed) return;
        failures = 0;
        if (payload) outgoing.shift();
        for (const row of rows) {
          if (closed) return;
          if (row.id <= cursor) continue;
          await receive(pc, row.payload_out);
          cursor = row.id;
        }
        delay = rows.length >= 100 ? 0 : connected ? 1300 : 400;
      } catch {
        fail();
      } finally {
        running = false;
        if (!closed)
          poll = setTimeout(pump, outgoing.length && !failures ? 0 : delay);
      }
    }
    async function start() {
      if (!(await permissions(video))) {
        if (!closed)
          stop(
            true,
            true,
            "Allow microphone" +
              (video ? " and camera" : "") +
              " access in Settings to make calls.",
          );
        return;
      }
      if (closed) return;
      const ice = servers();
      const media = await mediaDevices.getUserMedia({
        audio: true,
        video: video
          ? { facingMode: "user", width: 720, height: 1280, frameRate: 30 }
          : false,
      });
      if (closed) {
        release(media);
        return;
      }
      stream = media;
      if (
        !media.getAudioTracks().length ||
        (video && !media.getVideoTracks().length)
      )
        throw Error("Missing media");
      started = true;
      InCallManager.start({ media: video ? "video" : "audio", auto: true });
      InCallManager.setKeepScreenOn(true);
      setLocal(media);
      setStatus("Connecting…");
      const iceServers = await ice;
      if (closed) return;
      const peer = new RTCPeerConnection({ iceServers }) as NativePeer;
      pc = peer;
      deadline = setTimeout(fail, 45000);
      peer.addEventListener("icecandidate", (event) => {
        if (event.candidate?.candidate)
          enqueue({ type: "ice", candidate: event.candidate.toJSON() });
      });
      peer.addEventListener("track", (event) => {
        if (!closed && event.track?.kind === "video" && event.streams[0])
          setRemote(event.streams[0].toURL());
      });
      peer.addEventListener("connectionstatechange", () => {
        if (closed) return;
        switch (peer.connectionState) {
          case "connected": {
            connected = true;
            clearTimeout(deadline);
            setStatus("");
            if (!clock) {
              const time = Date.now();
              clock = setInterval(
                () => setElapsed(Math.floor((Date.now() - time) / 1000)),
                1000,
              );
            }
            break;
          }
          case "disconnected":
            connected = false;
            setStatus("Reconnecting…");
            clearTimeout(deadline);
            deadline = setTimeout(fail, 20000);
            break;
          case "failed":
          case "closed":
            fail();
            break;
        }
      });
      media.getTracks().forEach((track) => peer.addTrack(track, media));
      if (caller) await describe(peer, "offer");
      if (!closed && !running) {
        clearTimeout(poll);
        void pump();
      }
    }
    // Defer native setup so an immediately discarded effect never rings or hangs up.
    let mounted = false;
    const kickoff = setTimeout(() => {
      mounted = true;
      void start().catch(() =>
        stop(
          true,
          true,
          "Unable to start the call. Check media permissions and device availability.",
        ),
      );
    }, 0);
    return () => {
      clearTimeout(kickoff);
      back.remove();
      stop(mounted, false);
    };
  }, [room, caller, video]);

  const duration = [Math.floor(elapsed / 60), elapsed % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const preview = video && camera && local;
  const full = video && remote && showRemote;
  const toggleSpeaker = () => {
    try {
      InCallManager.setForceSpeakerphoneOn(!speaker);
      setSpeaker(!speaker);
    } catch {
      Alert.alert("Audio output", "Couldn’t change the audio route.");
    }
  };
  return (
    <View style={s.root}>
      {full ? (
        <RTCView
          style={StyleSheet.absoluteFill}
          streamURL={remote}
          objectFit="cover"
          zOrder={0}
        />
      ) : (
        <View style={s.center}>
          <View style={s.halo}>
            <View style={s.avatar}>
              <Ionicons
                name={video ? "videocam" : "call"}
                size={45}
                color="white"
              />
            </View>
          </View>
          <Text style={s.heading}>
            {video && !showRemote
              ? "Camera off"
              : video
                ? "Video call"
                : "Voice call"}
          </Text>
        </View>
      )}
      <View style={[s.top, { top: insets.top + 14 }]}>
        <Ionicons name="shield-checkmark" size={16} color="#86bbff" />
        <Text style={s.brand}>Fixora</Text>
        <View
          style={[s.dot, { backgroundColor: status ? "#fac461" : "#4bd7aa" }]}
        />
        <Text style={s.time}>{status || duration}</Text>
      </View>
      {preview && (
        <View style={[s.pip, { top: insets.top + 72 }]}>
          <RTCView
            style={StyleSheet.absoluteFill}
            streamURL={preview.toURL()}
            mirror={front}
            objectFit="cover"
            zOrder={1}
          />
        </View>
      )}
      <View style={[s.dock, { bottom: Math.max(insets.bottom, 12) }]}>
        <Action
          icon={muted ? "mic-off" : "mic"}
          label={muted ? "Unmute" : "Mute"}
          active={muted}
          disabled={!local}
          press={() => {
            local?.getAudioTracks().forEach((t) => {
              t.enabled = muted;
            });
            setMuted(!muted);
          }}
        />
        <Action
          icon={speaker ? "volume-high" : "ear"}
          label="Speaker"
          active={speaker}
          disabled={!local}
          press={toggleSpeaker}
        />
        {video && (
          <>
            <Action
              icon={camera ? "videocam" : "videocam-off"}
              label={camera ? "Video off" : "Video on"}
              active={!camera}
              disabled={!local}
              press={() => {
                local?.getVideoTracks().forEach((t) => {
                  t.enabled = !camera;
                });
                setCamera(!camera);
                send.current({ type: "camera", enabled: !camera });
              }}
            />
            <Action
              icon="camera-reverse"
              label="Flip"
              disabled={!camera || !local}
              press={() => {
                local?.getVideoTracks()[0]?._switchCamera();
                setFront(!front);
              }}
            />
          </>
        )}
        <Action icon="call" label="End" end press={() => hang.current()} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#091222",
    alignItems: "center",
    justifyContent: "center",
  },
  top: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 28,
    backgroundColor: "#101c30dc",
  },
  brand: { color: "white", fontFamily: "JakartaBold", fontSize: 15 },
  dot: { height: 6, width: 6, borderRadius: 3, marginLeft: 5 },
  time: {
    color: "#dfebfe",
    fontFamily: "JakartaSemi",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  center: { alignItems: "center", gap: 22, marginBottom: 56 },
  halo: {
    padding: 21,
    borderRadius: 90,
    backgroundColor: "#152e55",
    borderWidth: 1,
    borderColor: "#1f4375",
  },
  avatar: {
    height: 106,
    width: 106,
    borderRadius: 55,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { fontFamily: "JakartaBold", fontSize: 25, color: "white" },
  pip: {
    position: "absolute",
    right: 16,
    width: "29%",
    maxWidth: 132,
    aspectRatio: 0.69,
    borderRadius: 19,
    overflow: "hidden",
    borderColor: "#ffffff80",
    borderWidth: 1.5,
    backgroundColor: "#16233b",
  },
  dock: {
    position: "absolute",
    width: "95%",
    maxWidth: 440,
    backgroundColor: "#101a2de8",
    borderRadius: 32,
    flexDirection: "row",
    justifyContent: "space-evenly",
    paddingHorizontal: 5,
    paddingVertical: 15,
  },
  action: { flex: 1, maxWidth: 86, alignItems: "center", gap: 7 },
  circle: {
    width: "82%",
    maxWidth: 54,
    aspectRatio: 1,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#344158",
  },
  active: { backgroundColor: "white" },
  end: { backgroundColor: "#e43b52" },
  label: { fontSize: 11, color: "white", fontFamily: "JakartaSemi" },
});
