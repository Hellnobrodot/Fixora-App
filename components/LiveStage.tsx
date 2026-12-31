import { PanResponder as SheetResponder } from "react-native";
import { Pressable } from "./TouchFeedback";
import { FixoraSticker, stickerNames } from "./FixoraStickers";
import { LiveTray, GiftEvent, GiftCelebration } from "./LiveGifts";
import { LookRail, extraLooks } from "./LookRail";
import { router } from "expo-router";
import { Alert, Keyboard } from "react-native";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  Animated,
  AppState,
  Modal,
  NativeModules,
  Platform,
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
  newActivity,
  type Viewer,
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
  ...extraLooks,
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
  const [tray, openTray] = useState<"effects" | "gifts" | "stickers" | "">("");
  const [audience, showAudience] = useState(false);
  const [viewers, setViewers] = useState<Viewer[]>();
  const sheetY = useRef(new Animated.Value(0)).current;
  const sheetDrag = useRef(
    SheetResponder.create({
      onPanResponderMove: (_, g) => sheetY.setValue(Math.max(0, g.dy)),
      onPanResponderTerminate: () => sheetY.setValue(0),
      onMoveShouldSetPanResponder: (_, g) => g.dy > 5,
      onPanResponderRelease: (_, g) => {
        if (g.dy > 70 || g.vy > 0.7) {
          selectProfile(undefined);
          showAudience(false);
          sheetY.setValue(0);
        } else
          Animated.spring(sheetY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
      },
    }),
  ).current;
  const [profile, selectProfile] = useState<Viewer>();
  const [celebrations, celebrate] = useState<Activity[]>([]);
  const [older, setOlder] = useState<number>();
  const [loading, setLoading] = useState(false);
  const history = useRef<ScrollView>(null);
  const follow = useRef(true);
  const consent = useRef(false);
  const expiry = useRef(new Set<ReturnType<typeof setTimeout>>());
  function stick() {
    if (follow.current) history.current?.scrollToEnd({ animated: false });
  }
  async function backfill(before: number) {
    if (!before || loading) return;
    setLoading(true);
    try {
      const result = await command(
        pass.current,
        "history",
        undefined,
        undefined,
        undefined,
        before,
      );
      if (!alive.current || result.ended) return;
      const rows: Activity[] = result.events;
      setFeed((old) => rows.concat(old));
      setOlder(rows.length === 60 ? rows[0].id - 1 : undefined);
    } catch {
      if (alive.current) setOlder(before);
    } finally {
      if (alive.current) setLoading(false);
    }
  }
  useEffect(() => {
    if (!audience) return;
    let cancelled = false,
      refresh: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await command(pass.current, "audience");
        if (cancelled || !alive.current) return;
        if (result.ended) return exit("This session has ended.");
        setViewers(result.viewers);
      } catch {
        if (cancelled || !alive.current) return;
        setViewers(undefined);
      }
      refresh = setTimeout(load, 3000);
    }
    void load();
    return () => {
      cancelled = true;
      clearTimeout(refresh);
    };
  }, [audience]);
  function openProfile(id: string) {
    Alert.alert(
      host ? "End Live and open profile?" : "Leave Live and open profile?",
      host ? "Everyone will be disconnected." : "You’ll leave this broadcast.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Open profile",
          onPress: () => {
            exit();
            router.push({ pathname: "/profile/[id]", params: { id } } as never);
          },
        },
      ],
    );
  }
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
    expiry.current.forEach((t) => clearTimeout(t));
    expiry.current.clear();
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
      void backfill(session.cursor);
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
          const events = newActivity(snapshot.events, cursor);
          const gifts = events.filter((e) => e.kind === "gift");
          if (gifts.length) {
            celebrate((old) => old.concat(gifts));
            const timeout = setTimeout(() => {
              expiry.current.delete(timeout);
              celebrate((old) => old.filter((e) => !gifts.includes(e)));
            }, 31000);
            expiry.current.add(timeout);
          }
          if (events.length) {
            cursor = events[events.length - 1].id;
            setFeed((old) =>
              old.concat(events.filter((e) => e.kind !== "heart")),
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
      if (action === "stepdown") {
        consent.current = false;
        stopCamera();
      }
      const result = await command(pass.current, action, target, payload);
      if (result.ended) return exit("This broadcast has ended.");
      if (action === "request") consent.current = true;
      if (action === "comment" && payload === draft)
        type((old) => (old === draft ? "" : old));
      if (feedback) toggle(false);
    } catch (e) {
      if (action === "publish") {
        stopCamera();
        if (alive.current)
          await command(pass.current, "stepdown").catch(() => {});
      }
      if (alive.current && feedback)
        Alert.alert("Live video", (e as Error).message);
    } finally {
      if (alive.current && feedback) lock(false);
    }
  }
  useEffect(() => {
    if (!host && !busy && me?.stage === "approved" && consent.current) {
      consent.current = false;
      void act("publish");
    }
  }, [me?.stage, busy, host]);
  function request() {
    if (busy) return;
    if (me?.stage === "watching") {
      Alert.alert(
        "Request to join?",
        "If the host approves, your camera and microphone will turn on automatically and everyone in this Live will see and hear you. You can cancel while waiting.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Agree & request", onPress: () => void act("request") },
        ],
      );
    } else void act("stepdown");
  }
  const action =
    me?.stage === "watching"
      ? "Request"
      : me?.stage === "publishing"
        ? "Leave stage"
        : "Cancel request";
  const eye = room && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={room.count + " viewers, show audience"}
      hitSlop={4}
      style={[s.row, s.pill, { minHeight: 24, gap: 4, paddingHorizontal: 8 }]}
      onPress={() => {
        Keyboard.dismiss();
        toggle(false);
        setViewers(undefined);
        showAudience(true);
      }}
    >
      <Ionicons name="eye" size={13} color="white" />
      <Text style={[s.white, { fontSize: 12 }]}>{room.count}</Text>
    </Pressable>
  );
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
              {!room ? (
                <View style={{ width: 42 }} />
              ) : host ? (
                <View style={s.row}>
                  <Button
                    icon="ellipsis-horizontal"
                    label="Manage guests"
                    press={() => toggle(!menu)}
                  />
                  {eye}
                </View>
              ) : (
                <View style={{ alignItems: "flex-end", gap: 5 }}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    style={[
                      s.pill,
                      { minHeight: 28, backgroundColor: "#ef315d" },
                    ]}
                    onPress={request}
                  >
                    <Text style={[s.white, { fontSize: 12 }]}>{action}</Text>
                  </Pressable>
                  {eye}
                </View>
              )}
            </View>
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
                      label="Promote this Live"
                      press={async () => {
                        const { data } = await supabase.rpc("my_live_ad", {
                          pass_id: pass.current,
                        });
                        if (!data)
                          return Alert.alert("Live details unavailable");
                        Alert.alert(
                          "Promote until the stream ends",
                          "Everyone · GH₵5 maximum for one day. Review required. Checkout is paused. No charge today.",
                          [
                            { text: "Cancel" },
                            {
                              text: "Submit for review",
                              onPress: async () => {
                                const result = await supabase.rpc("campaign", {
                                  op: "create",
                                  item: data,
                                  duration: 1,
                                  daily: 5,
                                });
                                Alert.alert(
                                  result.error?.message ||
                                    "Submitted for review",
                                );
                              },
                            },
                          ],
                        );
                      }}
                    />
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
              <LookRail
                options={Object.fromEntries(
                  Object.entries(modes).filter(
                    ([k]) =>
                      NativeModules.FixoraLiveEffects?.version >= 2 ||
                      ![
                        "cross_process",
                        "strong_contrast",
                        "lighter",
                        "negative",
                        "vintage",
                      ].includes(k),
                  ),
                )}
                value={effect}
                choose={(k) => applyEffect(k as Mode)}
              />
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
                <ScrollView
                  ref={history}
                  style={{ maxHeight: 230, flexShrink: 1, flexGrow: 0 }}
                  contentContainerStyle={{ gap: 9 }}
                  maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
                  onLayout={stick}
                  onContentSizeChange={stick}
                  onScrollBeginDrag={() => {
                    follow.current = false;
                  }}
                  scrollEventThrottle={16}
                  onScroll={({ nativeEvent: n }) => {
                    follow.current =
                      n.contentSize.height -
                        n.layoutMeasurement.height -
                        n.contentOffset.y <
                      20;
                  }}
                >
                  <View>
                    {!!older && (
                      <Button
                        label={
                          loading ? "Loading…" : "Earlier comments & gifts"
                        }
                        press={() => void backfill(older)}
                      />
                    )}
                  </View>
                  {feed.map((e) => {
                    if (e.kind === "gift")
                      return <GiftEvent key={e.id} event={e} />;
                    const index =
                      e.kind === "comment"
                        ? stickerNames.findIndex(
                            (n) => e.body === "[" + n + "]",
                          )
                        : -1;
                    return (
                      <View key={e.id} style={s.row}>
                        <Face person={e} size={27} />
                        <Text style={[s.white, { flexShrink: 1 }]}>
                          <Text style={{ fontWeight: "800" }}>{e.name} </Text>
                          {e.kind === "arrival"
                            ? "joined the Live!"
                            : index >= 0
                              ? ""
                              : e.body}
                        </Text>
                        {index >= 0 && <FixoraSticker index={index} small />}
                      </View>
                    );
                  })}
                </ScrollView>
                {hearts.map((id) => (
                  <Heart key={id} />
                ))}
                {(tray === "gifts" || tray === "stickers") && (
                  <LiveTray
                    key={tray}
                    initial={tray}
                    host={host}
                    stickers={room.commenting}
                    pass={pass.current}
                    close={() => openTray("")}
                    send={(n) => {
                      openTray("");
                      void act(
                        "comment",
                        undefined,
                        n.startsWith("emoji:") ? n.slice(6) : "[" + n + "]",
                      );
                    }}
                  />
                )}
                <View style={s.row}>
                  <Button
                    label="Send heart"
                    icon="heart"
                    press={() => sendHeart()}
                  />
                  {!host && (
                    <Button
                      label="Send gifts"
                      icon="gift-outline"
                      press={() => {
                        Keyboard.dismiss();
                        openTray(tray === "gifts" ? "" : "gifts");
                      }}
                    />
                  )}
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
                        onFocus={() => openTray("")}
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
        {celebrations.map((e) => (
          <View
            key={e.id}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, s.center]}
          >
            <GiftCelebration event={e} />
          </View>
        ))}
        {audience && (
          <Modal
            transparent
            visible
            animationType="slide"
            onRequestClose={() =>
              profile ? selectProfile(undefined) : showAudience(false)
            }
          >
            <View
              style={{
                flex: 1,
                justifyContent: "flex-end",
                backgroundColor: "#0006",
              }}
            >
              <Pressable
                style={{ flex: 1 }}
                onPress={() => {
                  selectProfile(undefined);
                  showAudience(false);
                }}
              />
              <Animated.View
                style={{ height: "74%", transform: [{ translateY: sheetY }] }}
              >
                <SafeAreaView
                  edges={["bottom"]}
                  style={{
                    flex: 1,
                    backgroundColor: "#141421",
                    borderTopLeftRadius: 24,
                    borderTopRightRadius: 24,
                    padding: 16,
                    gap: 12,
                  }}
                >
                  <View
                    {...sheetDrag.panHandlers}
                    style={{
                      alignItems: "center",
                      height: 32,
                      justifyContent: "center",
                      marginTop: -12,
                    }}
                  >
                    <View
                      style={{
                        height: 5,
                        width: 48,
                        borderRadius: 4,
                        backgroundColor: "#aab1bf",
                      }}
                    />
                  </View>
                  <View
                    style={[s.row, { justifyContent: "space-between" }]}
                    {...sheetDrag.panHandlers}
                  >
                    <Text style={[s.white, { fontSize: 18 }]}>
                      {profile ? "Profile" : "Viewers · " + room?.count}
                    </Text>
                    <Button
                      icon={profile ? "arrow-back" : "close"}
                      label={profile ? "Back" : "Close"}
                      press={() =>
                        profile ? selectProfile(undefined) : showAudience(false)
                      }
                    />
                  </View>
                  <ScrollView
                    contentContainerStyle={{ gap: 16, paddingBottom: 16 }}
                  >
                    {profile ? (
                      <View style={{ alignItems: "center", gap: 10 }}>
                        <Face person={profile} size={88} />
                        <Text style={s.white}>{profile.name}</Text>
                        {!!profile.username && (
                          <Text style={s.white}>@{profile.username}</Text>
                        )}
                        {!!profile.bio && (
                          <Text style={s.white}>{profile.bio}</Text>
                        )}
                        <Button
                          label="Open full profile"
                          press={() => openProfile(profile.id)}
                        />
                      </View>
                    ) : !viewers ? (
                      <Text style={s.white}>Loading viewers…</Text>
                    ) : !viewers.length ? (
                      <Text style={s.white}>No viewers to show</Text>
                    ) : (
                      viewers.map((v) => (
                        <Pressable
                          key={v.id}
                          accessibilityRole="button"
                          style={s.row}
                          onPress={() => selectProfile(v)}
                        >
                          <Face person={v} />
                          <Text
                            numberOfLines={1}
                            style={[s.white, { flex: 1 }]}
                          >
                            {v.name}
                          </Text>
                          {v.total > 0 && (
                            <View
                              style={{
                                maxWidth: "55%",
                                alignItems: "flex-end",
                                gap: 4,
                              }}
                            >
                              <Text
                                style={{
                                  color: "#ffcf69",
                                  fontWeight: "800",
                                  fontSize: 12,
                                }}
                              >
                                {v.total} {v.total === 1 ? "gift" : "gifts"} ·{" "}
                                {v.credits} credits
                              </Text>
                              <View
                                style={{
                                  flexDirection: "row",
                                  flexWrap: "wrap",
                                  justifyContent: "flex-end",
                                  gap: 4,
                                }}
                              >
                                {Object.entries(v.gifts ?? {}).map(
                                  ([name, n]) => (
                                    <Text
                                      key={name}
                                      style={{
                                        color: "#ffd6ec",
                                        backgroundColor: "#562743",
                                        paddingHorizontal: 7,
                                        paddingVertical: 3,
                                        borderRadius: 10,
                                        fontSize: 11,
                                      }}
                                    >
                                      {name} ×{n}
                                    </Text>
                                  ),
                                )}
                              </View>
                            </View>
                          )}
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                </SafeAreaView>
              </Animated.View>
            </View>
          </Modal>
        )}
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: {
    backgroundColor: "#09090985",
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
