import { DeviceEventEmitter } from "react-native";
import { useDial } from "./Calls";
import { Pressable, ScrollView } from "./TouchFeedback";
import { VoiceBar } from "./VoiceBar";
import { FixoraSticker, stickerNames } from "./FixoraStickers";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Image,
  Keyboard,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import * as Picker from "expo-image-picker";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

import { download, upload } from "../data/chat";
import { colors } from "../constants/theme";
import Store from "@react-native-async-storage/async-storage";
import { supabase } from "../supabase";
import type { File } from "expo-file-system";

export function Ticks({ at }: { at: string }) {
  const state = React.useContext(Receipts);
  const read = Date.parse(state.read) >= Date.parse(at);
  const delivered = read || Date.parse(state.delivered) >= Date.parse(at);
  return (
    <View
      accessible
      accessibilityLabel={read ? "Read" : delivered ? "Delivered" : "Sent"}
    >
      <Ionicons
        name={
          read
            ? "checkmark-done"
            : delivered
              ? "checkmark-done-outline"
              : "checkmark-outline"
        }
        size={16}
        color={read ? "#fff" : "rgba(255,255,255,.68)"}
      />
    </View>
  );
}
export const Receipts = React.createContext({ read: "", delivered: "" });
export function useReceipts(thread: string | null, user: string) {
  const [state, set] = useState({ id: "", read: "", delivered: "" });
  useEffect(() => {
    if (!thread || !user) return;
    let live = true;
    const update = (m: any) => {
      if (live && m?.user_id && m.user_id !== user)
        set((prev) => ({
          id: thread,
          read:
            prev.id === thread && prev.read > m.last_read_at
              ? prev.read
              : m.last_read_at || "",
          delivered:
            prev.id === thread && prev.delivered > m.delivered_at
              ? prev.delivered
              : m.delivered_at || "",
        }));
    };
    const refresh = () =>
      supabase
        .from("conversation_members")
        .select("user_id,last_read_at,delivered_at")
        .eq("conversation_id", thread)
        .neq("user_id", user)
        .then(({ data }) => update(data?.[0]));
    void refresh();
    const ch = supabase
      .channel("receipts:" + thread + Date.now())
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversation_members",
          filter: "conversation_id=eq." + thread,
        },
        (e) => update(e.new),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    return () => {
      live = false;
      void supabase.removeChannel(ch);
    };
  }, [thread, user]);
  return state.id === thread ? state : { read: "", delivered: "" };
}
type Send = (body: string) => Promise<boolean>;
function icon(
  name: keyof typeof Ionicons.glyphMap,
  fn: () => void,
  label: string,
  color = "#454b50",
) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={fn}
    >
      <Ionicons name={name} size={22} color={color} />
    </Pressable>
  );
}
export function ChatActions({
  peer,
  profile,
}: {
  peer?: {
    id: string;
    full_name?: string;
    username?: string;
    avatar_url?: string;
  } | null;
  profile: () => void;
}) {
  const dial = useDial();
  function invite(audio: boolean) {
    if (!peer?.id) return Alert.alert("Contact not available");
    dial(peer, !audio);
  }
  return (
    <View style={[s.row, { gap: 21, paddingRight: 12 }]}>
      {icon("videocam-outline", () => invite(false), "Video call")}
      {icon("call-outline", () => invite(true), "Voice call")}
      {icon(
        "ellipsis-vertical",
        () =>
          Alert.alert(
            "Conversation",
            "Long press a received message to report it.",
            [{ text: "View profile", onPress: profile }, { text: "Close" }],
          ),
        "Conversation options",
      )}
    </View>
  );
}
const stickers = [
  "🔧",
  "🔋",
  "📱",
  "🧰",
  "⚙️",
  "💡",
  "🔌",
  "🛠️",
  "⚡",
  "🪛",
  "🖥️",
  "🎧",
];
const captions = [
  "Fixed!",
  "100%",
  "Oh no!",
  "On my way",
  "Working…",
  "Got it!",
  "Connected",
  "Repair time",
  "Fast!",
  "All set",
  "Ready",
  "Sounds good",
];
const emojis =
  "👋 😊 😄 😂 🤣 😍 🥰 😘 🥹 🤭 😅 😎 🤔 🙃 😭 🥲 😡 😮 😩 🤯 🤩 🫡 🤗 🥳 😴 🙏 👍 👎 👏 🙌 🤝 🤞 👌 💪 🫶 ❤️ 💙 💜 💛 💚 🔥 🎉 ✅ 💯 💸 🛒 📦 🚚 ⏰ 📞 📸 💬 🧑🏿‍🔧 🧑🏽‍💻 🌟 ☀️ 🌙 🚀 🥇 ☕".split(
    " ",
  );
function Motion({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence(
        [1, -1, 1, 0]
          .map((toValue) =>
            Animated.timing(v, {
              toValue,
              duration: 180,
              useNativeDriver: true,
            }),
          )
          .concat(Animated.delay(900)),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.Text
      style={{
        fontSize: size,
        transform: [
          {
            rotate: v.interpolate({
              inputRange: [-1, 1],
              outputRange: ["-17deg", "17deg"],
            }),
          },
        ],
      }}
    >
      {symbol}
    </Animated.Text>
  );
}
function Sticker({ i }: { i: number }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 5 }}>
      <Motion symbol={stickers[i]} />
      <Text
        style={{
          fontSize: 10,
          fontWeight: "900",
          color: "#123477",
          backgroundColor: "white",
          borderRadius: 7,
          paddingHorizontal: 4,
        }}
      >
        {captions[i]}
      </Text>
    </View>
  );
}
function Voice({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri),
    status = useAudioPlayerStatus(player);
  return (
    <View style={s.row}>
      {icon(
        status.playing ? "pause-circle" : "play-circle",
        async () => {
          if (status.playing) player.pause();
          else {
            if (status.didJustFinish) await player.seekTo(0);
            player.play();
          }
        },
        "Play or pause voice message",
        "#17386e",
      )}
      <Text>Voice · {Math.round(status.duration || 0)}s</Text>
    </View>
  );
}
function Attachment({
  thread,
  type,
  path,
}: {
  thread: string;
  type: string;
  path: string;
}) {
  const [uri, set] = useState(""),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true,
      file: File | undefined;
    download(thread, path, type === "voice")
      .then((f) => {
        if (!live) {
          f.delete();
          return;
        }
        file = f;
        set(f.uri);
      })
      .catch(() => fail(true));
    return () => {
      live = false;
      if (file?.exists) file.delete();
    };
  }, [thread, path, type]);
  const size = type === "sticker" ? 96 : 190;
  if (!uri) return <Text>{error ? "Media unavailable" : "•••"}</Text>;
  return type === "voice" ? (
    <Voice uri={uri} />
  ) : (
    <Image
      source={{ uri }}
      style={{
        height: size,
        width: size,
        borderRadius: type === "sticker" ? 30 : 10,
      }}
    />
  );
}
export function ChatContent({
  body,
  thread,
  children,
}: {
  body: string;
  thread: string;
  children: React.ReactNode;
}) {
  const [kind, value, path] = body?.split(":") || [];
  if (kind === "fxcall" && /^fx[a-f0-9-]{36}$/.test(value))
    return (
      <Text style={s.link}>
        Previous {path === "Voice" ? "voice" : "video"} invitation
      </Text>
    );
  if (kind === "fxsticker" && stickerNames[Number(value) - stickers.length])
    return <FixoraSticker index={Number(value) - stickers.length} />;
  if (kind === "fxsticker" && stickers[Number(value)])
    return <Sticker i={Number(value)} />;
  if (kind === "fxmedia" && path)
    return <Attachment thread={thread} type={value} path={path} />;
  return <>{children}</>;
}
export function ChatBar({
  thread,
  user,
  send,
  busy,
}: {
  thread: string;
  user: string;
  send: Send;
  busy: boolean;
}) {
  const [text, set] = useState(""),
    [panel, show] = useState(false),
    [tab, choose] = useState(2),
    [working, work] = useState(false);
  const [manage, edit] = useState(false),
    [favorites, fav] = useState<number[]>([]);
  const input = useRef<TextInput>(null),
    slide = useRef(new Animated.Value(0)).current;

  const key = "stickers:" + user;
  const [custom, setCustom] = useState<string[]>([]),
    [quote, setQuote] = useState("");
  useEffect(() => {
    const customKey = "custom-stickers:" + user;
    Store.getItem(customKey)
      .then((v) => setCustom(JSON.parse(v || "[]")))
      .catch(() => {});
    const x = DeviceEventEmitter.addListener("fixora-favourites", ([k, v]) => {
      if (k === key) fav(v);
      if (k === customKey) setCustom(v);
    });
    const y = DeviceEventEmitter.addListener("fixora-quote", ([id, body]) => {
      if (id === thread) {
        setQuote(body.slice(0, 120));
        show(false);
        setTimeout(() => input.current?.focus(), 250);
      }
    });
    return () => {
      x.remove();
      y.remove();
    };
  }, [user, thread]);
  useEffect(() => {
    Store.getItem(key)
      .then((v) => {
        if (v) fav(JSON.parse(v));
      })
      .catch(() => {});
  }, [key]);
  useEffect(() => {
    Animated.timing(slide, {
      toValue: panel ? 1 : 0,
      duration: 210,
      useNativeDriver: false,
    }).start();
  }, [panel]);
  async function run(fn: () => Promise<void>) {
    if (busy || working) return;
    work(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert("Chat", e instanceof Error ? e.message : "Please try again");
    } finally {
      work(false);
    }
  }
  function photo(camera = false, sticker = false) {
    void run(async () => {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        throw Error("Camera permission required");
      const pick = camera
        ? Picker.launchCameraAsync
        : Picker.launchImageLibraryAsync;
      const result = await pick({
        mediaTypes: ["images"],
        quality: 0.65,
        allowsEditing: sticker,
        aspect: [1, 1],
      });
      if (!result.canceled)
        await send(
          await upload(
            thread,
            result.assets[0].uri,
            sticker ? "sticker" : "photo",
          ),
        );
    });
  }
  function tile(i: number) {
    return (
      <Pressable
        style={{ width: "20%", alignItems: "center" }}
        key={i}
        onPress={() => {
          if (!manage) {
            void run(async () => {
              await send("fxsticker:" + i);
            });
            return;
          }
          const next = favorites.includes(i)
            ? favorites.filter((n) => n !== i)
            : [...favorites, i];
          fav(next);
          void Store.setItem(key, JSON.stringify(next));
        }}
      >
        {i >= stickers.length ? (
          <FixoraSticker small index={i - stickers.length} />
        ) : (
          <Sticker i={i} />
        )}
        {manage && <Text>{favorites.includes(i) ? "★" : "☆"}</Text>}
      </Pressable>
    );
  }
  return (
    <View>
      {!!quote && (
        <Pressable
          onPress={() => setQuote("")}
          style={{ backgroundColor: "#edf4ff", padding: 10 }}
        >
          <Text numberOfLines={2}>× Replying to {quote}</Text>
        </Pressable>
      )}
      <VoiceBar
        busy={busy || working}
        typing={!!text.trim()}
        onStart={() => {
          Keyboard.dismiss();
          show(false);
        }}
        onSend={async (uri) => {
          if (!(await send(await upload(thread, uri, "voice"))))
            throw Error("Recording not sent");
        }}
        onSubmit={() =>
          run(async () => {
            const body = text.trim();
            if (
              body &&
              (await send(quote ? "> " + quote + "\n" + body : body))
            ) {
              setQuote("");
              set((old) => (old === text ? "" : old));
            }
          })
        }
      >
        <View style={[s.row, s.pill]}>
          <Pressable
            accessibilityLabel="Emoji and stickers"
            onPress={() => {
              if (panel) {
                show(false);
                input.current?.focus();
              } else {
                Keyboard.dismiss();
                show(true);
              }
            }}
          >
            {panel ? (
              <Ionicons name="keypad-outline" size={22} />
            ) : (
              <Motion symbol="👋" size={21} />
            )}
          </Pressable>
          <TextInput
            ref={input}
            onFocus={() => show(false)}
            value={text}
            onChangeText={set}
            multiline
            placeholder="Message"
            placeholderTextColor="#696e74"
            style={{
              flex: 1,
              fontSize: 17,
              maxHeight: 105,
              color: "#171717",
            }}
          />
          {icon("attach", () => photo(), "Attach image")}
          {!text.trim() && icon("camera-outline", () => photo(true), "Camera")}
        </View>
      </VoiceBar>
      <Animated.View
        style={{
          height: slide.interpolate({
            inputRange: [0, 1],
            outputRange: [0, manage ? 410 : 276],
          }),
          overflow: "hidden",
          backgroundColor: "white",
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
        }}
      >
        {panel && (
          <>
            <Pressable onPress={() => show(false)} style={{ padding: 8 }}>
              <View
                style={{
                  alignSelf: "center",
                  width: 34,
                  height: 4,
                  borderRadius: 3,
                  backgroundColor: "#92979a",
                }}
              />
            </Pressable>
            <View
              style={[
                s.row,
                { justifyContent: "space-evenly", paddingBottom: 9 },
              ]}
            >
              {["😊", "Moving", "Stickers"].map((name, i) => (
                <Pressable
                  key={name}
                  onPress={() => {
                    choose(i);
                    edit(false);
                  }}
                  style={{
                    padding: 8,
                    borderRadius: 18,
                    backgroundColor: tab === i ? "#e7eefb" : "white",
                  }}
                >
                  <Text>{name}</Text>
                </Pressable>
              ))}
              {tab === 2 && (
                <Pressable onPress={() => edit(!manage)}>
                  <Text>{manage ? "Done" : "Manage"}</Text>
                </Pressable>
              )}
            </View>
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: 6,
                paddingBottom: 14,
              }}
            >
              {tab === 0 ? (
                <View style={s.wrap}>
                  {emojis.concat(stickers).map((e) => (
                    <Pressable
                      key={e}
                      style={{
                        width: "14%",
                        alignItems: "center",
                        paddingVertical: 4,
                      }}
                      onPress={() => set((t) => t + e)}
                    >
                      <Text style={{ fontSize: 28 }}>{e}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <>
                  {manage && (
                    <Text>Tap a sticker to add or remove a favourite.</Text>
                  )}
                  {tab === 2 && custom.length > 0 && (
                    <View style={s.wrap}>
                      {custom.map((body) => {
                        const path = body.split(":")[2],
                          source = path.split("/")[0];
                        return (
                          <Pressable
                            key={body}
                            onPress={() => {
                              if (manage) {
                                const next = custom.filter((v) => v !== body);
                                setCustom(next);
                                void Store.setItem(
                                  "custom-stickers:" + user,
                                  JSON.stringify(next),
                                );
                                return;
                              }
                              void run(async () => {
                                const f = await download(source, path, false);
                                try {
                                  await send(
                                    await upload(thread, f.uri, "sticker"),
                                  );
                                } finally {
                                  if (f.exists) f.delete();
                                }
                              });
                            }}
                          >
                            <Attachment
                              type="sticker"
                              path={path}
                              thread={source}
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                  {tab === 2 && favorites.length > 0 && (
                    <>
                      <Text style={s.label}>Favourites</Text>
                      <View style={s.wrap}>{favorites.map(tile)}</View>
                    </>
                  )}
                  <View style={s.wrap}>
                    {tab === 2 && (
                      <Pressable
                        style={{
                          width: "20%",
                          alignItems: "center",
                          paddingTop: 8,
                        }}
                        onPress={() => photo(false, true)}
                      >
                        <Ionicons
                          name="add-circle"
                          color={colors.blue}
                          size={28}
                        />
                        <Text style={{ fontSize: 11, textAlign: "center" }}>
                          Create sticker
                        </Text>
                      </Pressable>
                    )}
                    {[
                      ...stickerNames.map((_, i) => i + stickers.length),
                      ...stickers.map((_, i) => i),
                    ]
                      .filter(
                        (i) => tab === 2 || i >= stickers.length || i % 2 === 0,
                      )
                      .map(tile)}
                  </View>
                </>
              )}
            </ScrollView>
          </>
        )}
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  pill: {
    flex: 1,
    borderRadius: 25,
    minHeight: 48,
    backgroundColor: "white",
    paddingHorizontal: 13,
  },
  button: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    backgroundColor: colors.blue,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap" },
  label: { fontWeight: "700", margin: 10 },
  link: {
    padding: 8,
    backgroundColor: "white",
    borderRadius: 10,
    color: "#124395",
  },
});
