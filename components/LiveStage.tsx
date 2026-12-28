import { reactions, Reaction } from "./ReactionPack";
import { Alert, FlatList, Keyboard } from "react-native";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  Animated,
  AppState,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { RTCView, type MediaStream } from "react-native-webrtc";
import InCallManager from "react-native-incall-manager";
import { supabase } from "../supabase";
import { Image } from "./DeviceImage";
import {
  camera,
  command,
  iceServers,
  liveMesh,
  release,
  type Activity,
  type Member,
  type Snapshot,
} from "./LiveMedia";

const liveEffects =
  Platform.OS === "android" &&
  NativeModules.FixoraLiveEffects?.version >= 1 &&
  typeof NativeModules.WebRTCModule?.mediaStreamTrackSetVideoEffects ===
    "function";
const modes = {
  off: "Original",
  cross_process: "Cross process",
  strong_contrast: "Strong contrast",
  lighter: "Daylight",
  negative: "Negative",
  vintage: "Vintage",
  bright: "Brighten",
  smooth: "Soften skin",
  repair: "Green screen · Repair",
  store: "Green screen · Store",
  cover1: "Green screen · Cover 1",
  cover2: "Green screen · Cover 2",
};
type Mode = keyof typeof modes;
function Face({
  person,
  size = 38,
}: {
  person: Pick<Member, "avatar" | "name">;
  size?: number;
}) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  return person.avatar ? (
    <Image style={style} source={{ uri: person.avatar }} />
  ) : (
    <View style={[s.center, style, { backgroundColor: "#227aff" }]}>
      <Text style={s.white}>{person.name[0]}</Text>
    </View>
  );
}
function Button({
  icon,
  label,
  press,
  text,
}: {
  icon?: ComponentProps<typeof Ionicons>["name"];
  label: string;
  press: () => void;
  text?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={({ pressed }) => [s.row, s.pill, { opacity: pressed ? 0.55 : 1 }]}
    >
      {icon && <Ionicons name={icon} color="white" size={22} />}
      {(text || !icon) && <Text style={s.white}>{label}</Text>}
    </Pressable>
  );
}
function Heart({ point }: { point?: { x: number; y: number } }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 1750,
      useNativeDriver: true,
    }).start();
  }, [progress]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        ...(point
          ? { left: point.x - 32, top: point.y - 32 }
          : { right: 24, bottom: 90 }),
        opacity: Animated.subtract(1, progress),
        transform: [
          { translateY: Animated.multiply(progress, point ? -105 : -205) },
          { translateX: Animated.multiply(progress, -24) },
        ],
      }}
    >
      <Ionicons name="heart" color="#ff3262" size={point ? 64 : 38} />
    </Animated.View>
  );
}

type Props = {
  roomId?: string;
  host: boolean;
  title: string;
  close: () => void;
};
export function LiveStage({ roomId, host, title, close }: Props) {
  const [local, setLocal] = useState<MediaStream>(),
    [remote, setRemote] = useState<Record<string, string | undefined>>({}),
    [front, flip] = useState(true),
    [muted, mute] = useState(false);
  const [room, setRoom] = useState<Snapshot>(),
    [feed, setFeed] = useState<Activity[]>([]),
    [hearts, setHearts] = useState<number[]>([]);
  const [menu, toggle] = useState(false),
    [draft, type] = useState(""),
    [status, report] = useState(host ? "Opening camera…" : "Joining…"),
    [busy, lock] = useState(false);
  const alive = useRef(true),
    pass = useRef(""),
    self = useRef(""),
    media = useRef<MediaStream | undefined>(undefined),
    mesh = useRef<ReturnType<typeof liveMesh> | undefined>(undefined),
    joining = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    audio = useRef(false);
  const [effect, setEffect] = useState<Mode>("off");
  const [tray, openTray] = useState<"effects" | "stickers" | "">("");
  function applyEffect(mode: Mode) {
    if (!liveEffects || !local) return;
    const track = local.getVideoTracks()[0];
    if (!track) return;

    if (media.current !== local || track.readyState === "ended") return;
    try {
      // An empty processor array in RN WebRTC 124 double-releases the input.
      // Native null detaches the processor. Use exactly one factory otherwise.
      if (mode === "off")
        NativeModules.WebRTCModule.mediaStreamTrackSetVideoEffects(
          track.id,
          null,
        );
      else track._setVideoEffect("fixora." + mode);
      setEffect(mode);
    } catch {
      Alert.alert("Could not change camera effect");
    }
  }
  const lastTap = useRef<{ x: number; y: number; at: number } | null>(null);
  const lastHeart = useRef(0);
  const [burst, setBurst] = useState<{ x: number; y: number; at: number }>();
  function sendHeart(point?: { x: number; y: number; at: number }) {
    const now = Date.now();
    if (!room || busy || now - lastHeart.current < 300) return;
    lastHeart.current = now;
    if (point) setBurst(point);
    void act("heart");
  }
  const me = room?.people.find((p) => p.id === self.current);
  const stage = room?.people.filter((p) => p.stage === "publishing") || [];
  const requests =
    room?.people.filter((p) => !p.host && p.stage !== "watching") || [];
  function stopCamera() {
    mesh.current?.stopPublishing();
    release(media.current);
    media.current = undefined;
    if (alive.current) {
      setLocal(undefined);
      setEffect("off");
      openTray("");
      flip(true);
      mute(false);
    }
  }
  function cleanup() {
    if (!alive.current) return;
    alive.current = false;
    clearTimeout(timer.current);
    mesh.current?.close();
    stopCamera();
    if (audio.current) {
      InCallManager.setKeepScreenOn(false);
      InCallManager.stop();
    }
    if (pass.current) void command(pass.current, "leave").catch(() => {});
  }
  function exit(message?: string) {
    if (!alive.current) return;
    cleanup();
    close();
    if (message) Alert.alert("Live video", message);
  }
  function leave() {
    if (host && joining.current)
      Alert.alert("End live video?", "Everyone will be disconnected.", [
        { text: "Cancel" },
        { text: "End live", style: "destructive", onPress: () => exit() },
      ]);
    else exit();
  }
  async function capture() {
    const stream = await camera();
    if (!alive.current) {
      release(stream);
      return;
    }
    media.current = stream;
    setLocal(stream);
  }
  async function enter() {
    if (joining.current) return;
    joining.current = true;
    report("Connecting…");
    try {
      const servers = iceServers();
      const { data, error } =
        !host && roomId
          ? await supabase.rpc("fixora_watch_live", { broadcast_id: roomId })
          : await supabase.rpc("fixora_live_ticket", {
              room_id: roomId ?? null,
              caption: title,
              scheduled: null,
            });
      if (error || !data)
        throw Error(error?.message || "Live video unavailable");
      if (!alive.current) return;
      const session = await command(data, "enter");
      if (session.ended) throw Error("This broadcast has ended.");
      if (!alive.current) {
        void command(data, "leave").catch(() => {});
        return;
      }
      pass.current = data;
      self.current = session.connection;
      const ice = await servers;
      if (!alive.current) return;
      InCallManager.start({ media: "video", auto: true });
      audio.current = true;
      InCallManager.setKeepScreenOn(true);
      mesh.current = liveMesh(data, self.current, ice, (id, url) => {
        if (alive.current) setRemote((old) => ({ ...old, [id]: url }));
      });
      let cursor = session.cursor,
        failures = 0;
      async function poll() {
        if (!alive.current) return;
        try {
          const next = await command(
            data,
            "poll",
            undefined,
            undefined,
            undefined,
            cursor,
            mesh.current?.known(),
          );
          if (!alive.current) return;
          if (next.ended) return exit("This session has ended.");
          const snapshot: Snapshot = next;
          const mine = snapshot.people.find((p) => p.id === self.current);
          if (!mine) return exit("Session expired.");
          if (!host && mine.host)
            return exit("Open your own Live from your profile.");
          if (media.current && mine.stage === "watching" && !host) stopCamera();
          mesh.current?.sync(snapshot, media.current);
          setRoom(snapshot);
          const events = snapshot.events;
          if (events.length) {
            cursor = events[events.length - 1].id;
            setFeed((old) =>
              old.concat(events.filter((e) => e.kind !== "heart")).slice(-5),
            );
            setHearts((old) =>
              old
                .concat(
                  events.filter((e) => e.kind === "heart").map((e) => e.id),
                )
                .slice(-6),
            );
          }
          report("");
          failures = 0;
        } catch {
          if (!alive.current) return;
          if (++failures >= 4)
            return exit("Connection lost. Reopen Live to reconnect.");
          report("Reconnecting…");
        }
        if (alive.current) timer.current = setTimeout(poll, 850);
      }
      void poll();
    } catch (e) {
      exit((e as Error).message);
    }
  }
  useEffect(() => {
    alive.current = true;
    if (host)
      void capture()
        .then(() => report(""))
        .catch((e) => exit(e.message));
    else void enter();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") exit();
    });
    return () => {
      sub.remove();
      cleanup();
    };
  }, []);
  async function act(action: string, target?: string, payload?: string) {
    if (!pass.current || !alive.current || busy) return;
    const feedback = action !== "heart";
    if (feedback) lock(true);
    try {
      if (action === "publish") {
        if (media.current) return;
        await capture();
        if (!alive.current) return;
      }
      if (action === "stepdown") stopCamera();
      const result = await command(pass.current, action, target, payload);
      if (result.ended) return exit("This broadcast has ended.");
      if (action === "comment" && payload === draft)
        type((old) => (old === draft ? "" : old));
      if (feedback) toggle(false);
    } catch (e) {
      if (action === "publish") stopCamera();
      if (alive.current && feedback)
        Alert.alert("Live video", (e as Error).message);
    } finally {
      if (alive.current && feedback) lock(false);
    }
  }
  function request() {
    if (me?.stage === "approved") void act("publish");
    else if (me?.stage === "watching") void act("request");
    else void act("stepdown");
  }
  const action =
    me?.stage === "approved"
      ? "Join with camera"
      : me?.stage === "requested"
        ? "Cancel request"
        : me?.stage === "publishing"
          ? "Leave stage"
          : "Request to join";
  const tools = local && (
    <View style={s.row}>
      {liveEffects && (
        <Button
          icon={effect === "off" ? "color-wand-outline" : "color-wand"}
          label={"Camera effects · " + modes[effect]}
          press={() => {
            Keyboard.dismiss();
            openTray(tray === "effects" ? "" : "effects");
          }}
        />
      )}
      <Button
        label="Switch camera"
        icon="camera-reverse"
        press={() => {
          local.getVideoTracks()[0]?._switchCamera();
          flip(!front);
        }}
      />
      <Button
        label={muted ? "Unmute" : "Mute"}
        icon={muted ? "mic-off" : "mic"}
        press={() => {
          local.getAudioTracks().forEach((t) => (t.enabled = muted));
          mute(!muted);
        }}
      />
    </View>
  );
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() =>
        tray ? openTray("") : menu ? toggle(false) : leave()
      }
    >
      <View style={{ flex: 1, backgroundColor: "#101322" }}>
        <View style={[StyleSheet.absoluteFill, s.grid]}>
          {!room && local && (
            <RTCView
              style={StyleSheet.absoluteFill}
              streamURL={local.toURL()}
              objectFit="cover"
              mirror={front}
            />
          )}
          {stage.map((p) => {
            const mine = p.id === self.current,
              url = mine ? local?.toURL() : remote[p.id];
            return (
              <View
                key={p.id}
                style={[
                  s.center,
                  {
                    width: stage.length > 2 ? "50%" : "100%",
                    height: stage.length > 1 ? "50%" : "100%",
                    flexGrow: 1,
                  },
                ]}
              >
                {url ? (
                  <RTCView
                    streamURL={url}
                    style={StyleSheet.absoluteFill}
                    objectFit="cover"
                    mirror={mine && front}
                  />
                ) : (
                  <>
                    <Face person={p} size={80} />
                    <Text style={s.white}>Connecting to {p.name}…</Text>
                  </>
                )}
              </View>
            );
          })}
        </View>
        <SafeAreaView
          style={{ flex: 1, padding: 14, justifyContent: "space-between" }}
        >
          {room && !menu && (
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={({ nativeEvent: { locationX: x, locationY: y } }) => {
                const prev = lastTap.current,
                  at = Date.now();
                if (
                  prev &&
                  at - prev.at <= 310 &&
                  Math.hypot(x - prev.x, y - prev.y) <= 48
                ) {
                  lastTap.current = null;
                  sendHeart({ x, y, at });
                } else lastTap.current = { x, y, at };
              }}
            />
          )}
          {burst && <Heart key={burst.at} point={burst} />}
          <View pointerEvents="box-none" style={{ gap: 10 }}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Button icon="arrow-back" label="Leave" press={leave} />
              <View style={[s.row, { gap: 4 }]}>
                {stage.map((p) => (
                  <View key={p.id} accessible accessibilityLabel={p.name}>
                    <Face person={p} />
                    <View style={s.badge}>
                      {p.host ? (
                        <Text style={{ fontSize: 10, fontWeight: "800" }}>
                          Host
                        </Text>
                      ) : (
                        <Ionicons name="mic" size={12} color="#107aff" />
                      )}
                    </View>
                  </View>
                ))}
              </View>
              {room ? (
                host || stage.length > 1 ? (
                  <Button
                    icon="ellipsis-horizontal"
                    label={host ? "Manage guests" : "Join options"}
                    press={() => toggle(!menu)}
                  />
                ) : (
                  <Button
                    label={
                      me?.stage === "approved"
                        ? "Join"
                        : me?.stage === "requested"
                          ? "Pending"
                          : "Request"
                    }
                    press={() => toggle(!menu)}
                  />
                )
              ) : (
                <View style={{ width: 42 }} />
              )}
            </View>
            {room && (
              <View
                style={[s.row, s.pill, { alignSelf: "center", minHeight: 30 }]}
              >
                <Ionicons name="eye" size={15} color="white" />
                <Text style={s.white}>{room.count}</Text>
              </View>
            )}
            {!!status && (
              <Text style={[s.white, { alignSelf: "center" }]}>{status}</Text>
            )}
            {host && requests.some((p) => p.stage === "requested") && !menu && (
              <Button
                label={
                  "Join requests · " +
                  requests.filter((p) => p.stage === "requested").length
                }
                press={() => toggle(true)}
              />
            )}
            {!host && me?.stage === "approved" && !menu && (
              <Button label="Approved · Join with camera" press={request} />
            )}
            {menu && room && (
              <ScrollView
                style={{
                  maxHeight: 260,
                  backgroundColor: "#101322ed",
                  borderRadius: 22,
                }}
                contentContainerStyle={{ padding: 12, gap: 8 }}
                keyboardShouldPersistTaps="handled"
              >
                {host ? (
                  <>
                    <Button
                      label={
                        room.commenting
                          ? "Turn comments off"
                          : "Turn comments on"
                      }
                      press={() => void act("toggle")}
                    />
                    {!requests.length && (
                      <Text style={s.white}>No guest requests yet</Text>
                    )}
                    {requests.map((p) => (
                      <View key={p.id} style={s.row}>
                        <Face person={p} size={30} />
                        <Text numberOfLines={1} style={[s.white, { flex: 1 }]}>
                          {p.name}
                        </Text>
                        {p.stage === "requested" && (
                          <Button
                            label="Approve"
                            icon="checkmark"
                            press={() => void act("approve", p.id)}
                          />
                        )}
                        <Button
                          label="Remove"
                          icon="close"
                          press={() => void act("remove", p.id)}
                        />
                      </View>
                    ))}
                  </>
                ) : (
                  <Button label={action} press={request} />
                )}
              </ScrollView>
            )}
          </View>
          <View pointerEvents="box-none" style={{ gap: 10, flexShrink: 1 }}>
            <View style={{ alignSelf: "flex-end" }}>{tools}</View>
            {tray === "effects" && local && (
              <View
                style={{
                  gap: 9,
                  padding: 12,
                  borderRadius: 21,
                  backgroundColor: "#0b1424db",
                }}
              >
                <Text style={s.white}>Camera effects · {modes[effect]}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {(Object.keys(modes) as Mode[])
                    .filter(
                      (k) =>
                        NativeModules.FixoraLiveEffects?.version >= 2 ||
                        ![
                          "cross_process",
                          "strong_contrast",
                          "lighter",
                          "negative",
                          "vintage",
                        ].includes(k),
                    )
                    .map((k) => (
                      <Pressable
                        key={k}
                        onPress={() => applyEffect(k)}
                        style={{
                          paddingHorizontal: 16,
                          paddingVertical: 12,
                          borderRadius: 24,
                          backgroundColor:
                            k === effect ? "#286ff1" : "#ffffff28",
                        }}
                      >
                        <Text style={s.white}>{modes[k]}</Text>
                      </Pressable>
                    ))}
                </ScrollView>
                <Text style={{ color: "#d4dfef", fontSize: 12 }}>
                  Green screen effects need a green backdrop.
                </Text>
              </View>
            )}
            {!room ? (
              <View style={{ gap: 12 }}>
                <Text style={[s.white, { fontSize: 20 }]}>{title}</Text>
                {local && !joining.current && (
                  <Button
                    icon="radio"
                    text
                    label="Go live"
                    press={() => void enter()}
                  />
                )}
              </View>
            ) : (
              <>
                <View
                  style={{
                    gap: 9,
                    flexShrink: 1,
                    overflow: "hidden",
                    justifyContent: "flex-end",
                  }}
                >
                  {feed.map((e, i) => (
                    <View
                      key={e.id}
                      style={[
                        s.row,
                        { opacity: 1 - (feed.length - 1 - i) * 0.13 },
                      ]}
                    >
                      <Face person={e} size={27} />
                      <Text numberOfLines={2} style={[s.white, { flex: 1 }]}>
                        <Text style={{ fontWeight: "800" }}>{e.name} </Text>
                        {e.kind === "arrival"
                          ? "joined the Live!"
                          : reactions.some((r) => e.body === "[" + r.name + "]")
                            ? ""
                            : e.body}
                      </Text>
                      {e.kind === "comment" &&
                        reactions.some(
                          (r) => e.body === "[" + r.name + "]",
                        ) && (
                          <Reaction
                            index={reactions.findIndex(
                              (r) => e.body === "[" + r.name + "]",
                            )}
                            size={58}
                          />
                        )}
                    </View>
                  ))}
                </View>
                {hearts.map((id) => (
                  <Heart key={id} />
                ))}
                {tray === "stickers" && room.commenting && (
                  <View
                    style={{
                      height: 82,
                      backgroundColor: "#0a1224cc",
                      borderRadius: 20,
                    }}
                  >
                    <FlatList
                      horizontal
                      initialNumToRender={5}
                      windowSize={3}
                      showsHorizontalScrollIndicator={false}
                      data={reactions}
                      keyExtractor={(item) => item.name}
                      renderItem={({ item, index }) => (
                        <Pressable
                          accessibilityLabel={"Send " + item.name}
                          style={{ padding: 9 }}
                          onPress={() => {
                            openTray("");
                            void act(
                              "comment",
                              undefined,
                              "[" + item.name + "]",
                            );
                          }}
                        >
                          <Reaction index={index} size={61} />
                        </Pressable>
                      )}
                    />
                  </View>
                )}
                <View style={s.row}>
                  <Button
                    label="Send heart"
                    icon="heart"
                    press={() => sendHeart()}
                  />
                  {room.commenting ? (
                    <>
                      <Button
                        label="Live stickers"
                        icon="happy-outline"
                        press={() => {
                          Keyboard.dismiss();
                          openTray(tray === "stickers" ? "" : "stickers");
                        }}
                      />
                      <TextInput
                        style={[s.white, s.pill, { flex: 1 }]}
                        placeholder="Type a message…"
                        placeholderTextColor="#ffffffda"
                        value={draft}
                        onChangeText={type}
                        maxLength={280}
                        returnKeyType="send"
                        onSubmitEditing={() => {
                          if (draft.trim())
                            void act("comment", undefined, draft);
                        }}
                      />
                      {!!draft.trim() && (
                        <Button
                          label="Send"
                          icon="send"
                          press={() => void act("comment", undefined, draft)}
                        />
                      )}
                    </>
                  ) : (
                    <Text style={s.white}>Comments off</Text>
                  )}
                </View>
              </>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: {
    backgroundColor: "#10162870",
    borderRadius: 28,
    minHeight: 44,
    paddingHorizontal: 11,
    justifyContent: "center",
  },
  white: {
    color: "white",
    fontSize: 15,
    fontWeight: "600",
    textShadowColor: "#000a",
    textShadowRadius: 5,
  },
  badge: {
    position: "absolute",
    bottom: -3,
    right: 0,
    backgroundColor: "white",
    borderRadius: 10,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
});
