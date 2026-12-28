import { Dialog as Alert } from "./Dialogs";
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
  type MediaStreamTrack,
} from "react-native-webrtc";
import { supabase } from "../supabase";
import { GroupStage, type Person, type Link, type Remote } from "./GroupStage";

type Props = {
  room: string;
  root: string;
  peer: Person;
  uid: string;
  caller: boolean;
  video: boolean;
  audioOnly: boolean;
  finish: () => void;
};
type Candidate = ReturnType<RTCIceCandidate["toJSON"]>;
// v124 references a private event-target-shim subpath that Expo's
// bundler resolution cannot see. Describe only the native events used here.
type PeerEvents = {
  icecandidate: { candidate: RTCIceCandidate | null };
  track: { track: MediaStreamTrack | null; streams: MediaStream[] };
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
  | { type: "receiveVideo"; enabled: boolean }
  | { type: "bye" }
  | { type: "mute"; enabled: boolean }
  | { type: "reaction"; emoji: string }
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

const capture = { facingMode: "user", width: 360, height: 640, frameRate: 18 };
function connect(
  room: string,
  caller: boolean,
  media: MediaStream,
  video: boolean,
  iceServers: Server[],
  patch: (state: Partial<Remote>) => void,
  finish: (failed: boolean) => void,
) {
  let closed = false,
    connected = false;
  let pc: NativePeer;
  let fallback: MediaStream | undefined;
  let restart: ReturnType<typeof setTimeout> | undefined;
  let count = 1,
    allowVideo = true;
  let changes = Promise.resolve();
  // Keep the combined uplink bounded as each guest adds another encoder.
  function tune(size = count) {
    count = size;
    changes = changes
      .then(async () => {
        if (closed || !video) return;
        const tx = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === "video");
        if (!tx) return;
        const sender = tx.sender;
        const track = media.getVideoTracks()[0] ?? null;
        if (sender.track !== track) await sender.replaceTrack(track);
        if (closed || !track) return;
        const params = sender.getParameters();
        if (!params.encodings.length) return;
        for (const enc of params.encodings) {
          enc.active = allowVideo && track.enabled;
          enc.maxBitrate = Math.min(520000, Math.floor(720000 / count));
          enc.maxFramerate = count >= 4 ? 12 : count > 1 ? 15 : 18;
          enc.scaleResolutionDownBy = count >= 4 ? 2 : count > 1 ? 1.5 : 1;
        }
        await sender.setParameters(params);
      })
      .catch(() => {
        /* Native encoders may only support their default limits. */
      });
    return changes;
  }
  let poll: ReturnType<typeof setTimeout> | undefined,
    deadline: ReturnType<typeof setTimeout> | undefined;
  let cursor = 0,
    failures = 0,
    running = false;
  const side = caller ? "caller" : "callee";
  const outgoing: Signal[] = [];
  const early: Candidate[] = [];
  const observed = new Set<string>();
  let pending: AbortController | undefined;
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
    clearTimeout(restart);
    fallback?.release(false);
    pending?.abort();
    if (notify) void exchange({ type: "bye" }).catch(() => {});
    try {
      pc?.close();
    } catch {}

    if (leave) finish(!!message);
  }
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
  async function describe(peer: RTCPeerConnection, type: "offer" | "answer") {
    const description =
      type === "offer"
        ? await peer.createOffer({ iceRestart: !!peer.remoteDescription })
        : await peer.createAnswer();
    if (closed) return;
    await peer.setLocalDescription(description);
    if (!closed) enqueue({ type, sdp: description.sdp });
  }
  async function receive(peer: RTCPeerConnection, msg: Signal) {
    if (msg.type === "bye") {
      stop(false, true);
      return;
    }
    if (msg.type === "receiveVideo") {
      allowVideo = msg.enabled;
      tune();
      return;
    }
    if (msg.type === "camera") {
      patch({ camera: msg.enabled });
      return;
    }
    if (msg.type === "mute") {
      patch({ muted: msg.enabled });
      return;
    }
    if (msg.type === "reaction") {
      if (reactions.includes(msg.emoji)) patch({ reaction: msg.emoji });
      return;
    }
    if (msg.type === "ice") {
      const key = JSON.stringify(msg.candidate);
      if (observed.has(key)) return;
      observed.add(key);
      if (!peer.remoteDescription) early.push(msg.candidate);
      else
        await peer
          .addIceCandidate(new RTCIceCandidate(msg.candidate))
          .catch(() => {});
      return;
    }
    if (
      peer.remoteDescription?.sdp === msg.sdp ||
      (caller && peer.signalingState !== "have-local-offer") ||
      msg.type !== (caller ? "answer" : "offer")
    )
      return;
    await peer.setRemoteDescription({ type: msg.type, sdp: msg.sdp });
    if (closed) return;
    if (video && !caller) {
      // An audio-only answer still needs a negotiated sender for later camera use.
      const tx = peer
        .getTransceivers()
        .find((t) => t.receiver.track?.kind === "video");
      if (tx) tx.direction = "sendrecv";
    }
    for (const ice of early) {
      if (closed) return;
      await peer.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
    }
    early.length = 0;
    if (!caller && !closed) await describe(peer, "answer");
    tune();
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
        if (!closed && ++failures >= 8 && !connected) fail();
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
      delay =
        rows.length >= 100 ? 0 : connected ? 1850 + Math.random() * 300 : 400;
    } catch {
      fail();
    } finally {
      running = false;
      if (!closed)
        poll = setTimeout(pump, outgoing.length && !failures ? 0 : delay);
    }
  }

  async function start() {
    const peer = new RTCPeerConnection({ iceServers }) as NativePeer;
    pc = peer;
    deadline = setTimeout(fail, 45000);
    peer.addEventListener("icecandidate", (event) => {
      if (event.candidate?.candidate)
        enqueue({ type: "ice", candidate: event.candidate.toJSON() });
    });
    peer.addEventListener("track", (event) => {
      if (!closed && event.track?.kind === "video") {
        const source =
          event.streams[0] ?? (fallback ??= new MediaStream([event.track]));
        patch({ url: source.toURL() });
      }
    });
    peer.addEventListener("connectionstatechange", () => {
      if (closed) return;
      switch (peer.connectionState) {
        case "connected": {
          connected = true;
          clearTimeout(restart);
          restart = undefined;
          tune();
          clearTimeout(deadline);

          patch({ status: "" });
          break;
        }
        case "failed":
        case "disconnected":
          connected = false;
          patch({ status: "Reconnecting…" });
          if (!restart) {
            clearTimeout(deadline);
            deadline = setTimeout(fail, 35000);
            // Only the original offerer restarts ICE, avoiding simultaneous offers.
            restart = setTimeout(() => {
              if (
                caller &&
                !closed &&
                !connected &&
                peer.signalingState === "stable"
              )
                void describe(peer, "offer").catch(() => {});
            }, 3500);
          }
          break;
        case "closed":
          fail();
          break;
      }
    });
    media.getTracks().forEach((track) => peer.addTrack(track, media));
    if (caller && video && !media.getVideoTracks().length)
      peer.addTransceiver("video", { direction: "sendrecv", streams: [media] });
    if (caller) await describe(peer, "offer");
    if (!closed && !running) {
      clearTimeout(poll);
      void pump();
    }
  }

  void start().catch(fail);
  return {
    tune,
    send: enqueue,
    close: (notify: boolean) => stop(notify, false),
  };
}
const reactions = ["❤️", "👍", "😂", "👏", "🔥", "🎉"];

export function NativeMedia({
  room,
  root,
  peer,
  uid,
  caller,
  video,
  audioOnly,
  finish,
}: Props) {
  const insets = useSafeAreaInsets();
  const done = useRef(finish);
  done.current = finish;
  const initiallyOn = video && !audioOnly;
  const alive = useRef(false);
  const [switching, setSwitching] = useState(false);
  const hang = useRef(() => done.current());
  const links = useRef(new Map<string, ReturnType<typeof connect>>());
  const [remotes, setRemotes] = useState<Record<string, Remote>>({});
  const [ringing, setRinging] = useState<Person[]>([]);
  const [local, setLocal] = useState<MediaStream>();
  const [me, setMe] = useState<Person>({ id: uid });
  const [muted, setMuted] = useState(false),
    [speaker, setSpeaker] = useState(video),
    [camera, setCamera] = useState(initiallyOn),
    [front, setFront] = useState(true);
  const flags = useRef({ muted: false, camera: initiallyOn, audioOnly });
  const [elapsed, setElapsed] = useState(0);
  const [mine, react] = useState("");
  const [picker, pick] = useState(false);
  const [groupReady, ready] = useState(false);
  const refresh = useRef(() => {});
  useEffect(() => {
    if (mine) {
      const timer = setTimeout(() => react(""), 2400);
      return () => clearTimeout(timer);
    }
  }, [mine]);
  function broadcast(message: Signal) {
    links.current.forEach((link) => link.send(message));
  }
  useEffect(() => {
    let closed = false,
      started = false,
      stream: MediaStream | undefined,
      clock: ReturnType<typeof setInterval> | undefined,
      poll: ReturnType<typeof setTimeout> | undefined;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    alive.current = true;
    const peers = links.current;
    function stop(notify: boolean, leave: boolean, message?: string) {
      if (closed) return;
      closed = true;
      alive.current = false;
      clearInterval(clock);
      clearTimeout(poll);
      timers.forEach(clearTimeout);
      if (notify && !peers.has(room))
        void supabase
          .rpc("fixora_signal", {
            room,
            side: caller ? "caller" : "callee",
            payload: { type: "bye" },
            after_id: 0,
          })
          .then(() => {});
      peers.forEach((link) => link.close(notify));
      peers.clear();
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

    async function start() {
      if (!(await permissions(initiallyOn))) {
        if (!closed)
          stop(
            true,
            true,
            "Allow microphone" +
              (initiallyOn ? " and camera" : "") +
              " access in Settings to make calls.",
          );
        return;
      }
      if (closed) return;
      const ice = servers();
      const media = await mediaDevices.getUserMedia({
        audio: true,
        video: initiallyOn ? capture : false,
      });
      if (closed) {
        release(media);
        return;
      }
      stream = media;
      if (
        !media.getAudioTracks().length ||
        (initiallyOn && !media.getVideoTracks().length)
      )
        throw Error("Missing media");
      started = true;
      InCallManager.start({ media: video ? "video" : "audio", auto: true });
      InCallManager.setKeepScreenOn(true);
      setLocal(media);

      const iceServers = await ice;
      if (closed) return;

      void supabase
        .from("profiles")
        .select("id,full_name,username,avatar_url")
        .eq("id", uid)
        .maybeSingle()
        .then(({ data }) => {
          if (data && !closed) setMe(data);
        });
      function attach({ link, initiator, person }: Link) {
        if (peers.has(link)) return;
        function patch(state: Partial<Remote>) {
          if (closed) return;
          setRemotes((old) => ({ ...old, [link]: { ...old[link], ...state } }));
          if (state.status === "" && !clock) {
            const t = Date.now();
            clock = setInterval(
              () => setElapsed(Math.floor((Date.now() - t) / 1000)),
              1000,
            );
          }
          if (state.reaction) {
            clearTimeout(timers.get(link));
            timers.set(
              link,
              setTimeout(() => patch({ reaction: "" }), 2400),
            );
          }
        }
        patch({ person, status: "Connecting…", camera: video, muted: false });
        const connection = connect(
          link,
          initiator,
          media,
          video,
          iceServers,
          patch,
          (failed) => {
            if (link === room)
              stop(
                false,
                true,
                failed ? "Connection lost. Try calling again." : undefined,
              );
            else
              patch({
                status: failed ? "Unavailable" : "Left",
                url: undefined,
              });
          },
        );
        peers.set(link, connection);
        if (flags.current.audioOnly)
          connection.send({ type: "receiveVideo", enabled: false });
        if (flags.current.muted)
          connection.send({ type: "mute", enabled: true });
        if (video && !flags.current.camera)
          connection.send({ type: "camera", enabled: false });
      }
      attach({ link: room, initiator: caller, person: peer, ringing: false });
      let busy = false;
      async function check() {
        if (closed || busy) return;
        busy = true;
        clearTimeout(poll);
        try {
          const { data, error } = await supabase.rpc("fixora_links", {
            room: root,
          });
          if (closed || error || !data) return;
          const rows = data as Link[];
          const previous = peers.size;
          if (!rows.some((r) => r.link === room)) {
            stop(false, true);
            return;
          }
          ready(true);
          setRinging(rows.filter((r) => r.ringing).map((r) => r.person));
          for (const row of rows) if (!row.ringing) attach(row);
          peers.forEach((connection, id) => {
            if (rows.some((r) => r.link === id)) return;
            connection.close(false);
            peers.delete(id);
            clearTimeout(timers.get(id));
            setRemotes((old) => {
              const next = { ...old };
              delete next[id];
              return next;
            });
          });
          if (previous !== peers.size)
            peers.forEach((link) => link.tune(peers.size));
        } finally {
          busy = false;
          if (!closed) poll = setTimeout(check, 2200);
        }
      }
      refresh.current = check;
      void check();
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
  }, [room, caller, video, initiallyOn]);

  const duration = [Math.floor(elapsed / 60), elapsed % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  const status = remotes[room]?.status ?? "Preparing call…";
  async function toggleVideo() {
    if (!local || switching) return;
    setSwitching(true);
    try {
      if (!camera && !local.getVideoTracks().length) {
        if (!(await permissions(true))) throw Error("permission");
        if (!alive.current) return;
        const extra = await mediaDevices.getUserMedia({
          audio: false,
          video: capture,
        });
        if (!alive.current) {
          release(extra);
          return;
        }
        const track = extra.getVideoTracks()[0];
        if (!track) {
          release(extra);
          throw Error("camera");
        }
        local.addTrack(track);
        extra.release(false);
      }
      local.getVideoTracks().forEach((t) => {
        t.enabled = !camera;
      });
      flags.current.camera = !camera;
      setCamera(!camera);
      links.current.forEach((link) => link.tune());
      if (flags.current.audioOnly) {
        flags.current.audioOnly = false;
        broadcast({ type: "receiveVideo", enabled: true });
      }
      broadcast({ type: "camera", enabled: !camera });
    } catch {
      if (alive.current)
        Alert.alert(
          "Camera unavailable",
          "Check camera permission. Audio will continue.",
        );
    } finally {
      if (alive.current) setSwitching(false);
    }
  }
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
      <GroupStage
        me={me}
        mine={mine}
        local={camera ? local?.toURL() : undefined}
        front={front}
        muted={muted}
        remotes={Object.values(remotes).map((r) =>
          flags.current.audioOnly ? { ...r, camera: false } : r,
        )}
        peer={peer}
        video={video}
        duration={status || duration}
        room={root}
        ringing={ringing}
        canInvite={groupReady && caller && room === root && !status}
        refresh={() => refresh.current()}
        toggle={() => pick(!picker)}
      />
      {picker && (
        <View
          style={[s.reactions, { bottom: Math.max(insets.bottom, 12) + 108 }]}
        >
          {reactions.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => {
                react(emoji);
                broadcast({ type: "reaction", emoji });
                pick(false);
              }}
            >
              <Text style={{ fontSize: 26 }}>{emoji}</Text>
            </Pressable>
          ))}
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
            flags.current.muted = !muted;
            broadcast({ type: "mute", enabled: !muted });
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
              disabled={!local || switching}
              press={toggleVideo}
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
  reactions: {
    position: "absolute",
    backgroundColor: "#29283e",
    padding: 14,
    borderRadius: 30,
    flexDirection: "row",
    gap: 10,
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
