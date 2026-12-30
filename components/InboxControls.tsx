import { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  Switch,
  ScrollView,
  StyleSheet,
  PanResponder,
} from "react-native";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { BlurView } from "expo-blur";
import Animated, { SlideInUp } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import LottieView from "lottie-react-native";
import { usePreferences, changePreference } from "../data/localPreferences";
import { Dialog } from "./Dialogs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

export function Unavailable({
  mine,
  undo,
}: {
  mine: boolean;
  undo: () => void;
}) {
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        flex: 1,
        gap: 14,
      }}
    >
      <LottieView
        source={require("../assets/characters/Oops.json")}
        autoPlay
        loop
        style={{ width: 152, height: 152 }}
      />
      <Text style={s.text}>
        {mine ? "You blocked this person" : "This person is unavailable"}
      </Text>
      {mine && (
        <Pressable onPress={undo}>
          <Text style={[s.text, { color: "#215ddd" }]}>Unblock</Text>
        </Pressable>
      )}
    </View>
  );
}
const controls = {
  show_online: "Show when I’m online",
  show_seen: "Show last seen",
  allow_chats: "Receive direct messages",
  allow_voice: "Receive voice calls",
  allow_video: "Receive video calls",
};
export function useInboxControls(uid: string, focused: boolean) {
  const [blocks, set] = useState<Record<string, "mine" | "other">>({}),
    [menu, open] = useState<any>(null),
    [prefs, save] = useState<any>(),
    [busy, wait] = useState(false);
  const local = usePreferences(),
    router = useRouter(),
    insets = useSafeAreaInsets();
  useEffect(() => {
    set({});
    save(undefined);
    open(null);
  }, [uid]);
  useEffect(() => {
    if (!uid || !focused) return;
    let live = true;
    async function refresh() {
      const { data } = await supabase.rpc("fixora_boundaries");
      if (live && data) {
        const b: Record<string, "mine" | "other"> = {};
        for (const r of data)
          if (b[r.blocked_id] !== "mine")
            b[r.blocked_id] = r.mine ? "mine" : "other";
        set(b);
      }
    }
    refresh();
    const timer = setInterval(refresh, 12000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [uid, focused]);
  async function settings(start: () => void) {
    open({ start });
    const { data, error } = await supabase
      .from("inbox_controls")
      .select("*")
      .eq("owner_id", uid)
      .maybeSingle();
    if (error) Dialog.alert("Could not load settings", error.message);
    else save(data || {});
  }
  async function toggle(key: string) {
    wait(true);
    const { data, error } = await supabase
      .from("inbox_controls")
      .upsert({ owner_id: uid, [key]: prefs[key] === false })
      .select()
      .single();
    wait(false);
    if (error) Dialog.alert("Could not save", error.message);
    else save(data);
  }
  async function block(peer: string) {
    const mine = blocks[peer] === "mine";
    const run = async () => {
      const q = supabase.from("member_blocks");
      const { error } = await (mine
        ? q.delete().eq("owner_id", uid).eq("blocked_id", peer)
        : q.insert({ owner_id: uid, blocked_id: peer }));
      if (error) return Dialog.alert("Could not update block", error.message);
      set((old) => {
        const next = { ...old };
        if (mine) delete next[peer];
        else next[peer] = "mine";
        return next;
      });
      const { data } = await supabase.rpc("fixora_boundaries");
      if (data) {
        const r = data.find((x: any) => x.blocked_id === peer);
        if (r) set((old) => ({ ...old, [peer]: r.mine ? "mine" : "other" }));
      }
    };
    if (mine) return run();
    Dialog.alert(
      "Block this person?",
      "Direct messages and calls will stop. You’ll also unfollow each other.",
      [{ text: "Cancel" }, { text: "Block", onPress: () => void run() }],
    );
  }
  const dismiss = () => open(null),
    swipe = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy < -6,
      onPanResponderRelease: (_, g) => {
        if (g.dy < -28) dismiss();
      },
    });
  const row = (icon: any, title: string, action: () => void) => (
    <Pressable
      style={s.row}
      onPress={() => {
        dismiss();
        action();
      }}
    >
      <Ionicons name={icon} size={21} />
      <Text style={s.text}>{title}</Text>
    </Pressable>
  );
  return {
    blocks,
    block,
    settings,
    open,
    sheet: menu && (
      <Modal transparent onRequestClose={dismiss} animationType="fade">
        <BlurView intensity={28} style={StyleSheet.absoluteFill} />
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: "#11244055" }]}
          onPress={dismiss}
        />
        <Animated.View
          entering={SlideInUp.duration(260)}
          style={{
            maxHeight: "90%",
            backgroundColor: "white",
            paddingTop: insets.top + 8,
            paddingHorizontal: 22,
            borderBottomLeftRadius: 26,
            borderBottomRightRadius: 26,
          }}
        >
          <View style={s.row}>
            <Text style={[s.text, { fontSize: 21 }]}>
              {menu.peer ? menu.name : "Chat controls"}
            </Text>
            <Pressable hitSlop={12} onPress={dismiss}>
              <Ionicons name="close" size={24} />
            </Pressable>
          </View>
          <ScrollView>
            {menu.peer ? (
              <>
                {row("pin", menu.pinned ? "Unpin chat" : "Pin chat", menu.pin)}
                {row("person", "View profile", menu.profile)}
                {blocks[menu.peer] !== "other" &&
                  row(
                    "ban",
                    blocks[menu.peer] ? "Unblock" : "Block this person",
                    () => block(menu.peer),
                  )}
              </>
            ) : (
              <>
                {row(
                  "chatbubble",
                  "New message",
                  menu.start || (() => router.push("/chat" as never)),
                )}
                {prefs &&
                  Object.entries(controls).map(([key, label]) => (
                    <View style={s.row} key={key}>
                      <Text style={s.text}>{label}</Text>
                      <Switch
                        disabled={busy}
                        value={prefs[key] !== false}
                        onValueChange={() => toggle(key)}
                      />
                    </View>
                  ))}
                <View style={s.row}>
                  <Text style={s.text}>Message previews</Text>
                  <Switch
                    value={local.preview}
                    onValueChange={(v) => changePreference("preview", v)}
                  />
                </View>
                {row("settings", "Settings & privacy", () =>
                  router.push("/profile/settings"),
                )}
              </>
            )}
          </ScrollView>
          <View
            {...swipe.panHandlers}
            style={{ padding: 16, alignItems: "center" }}
          >
            <View
              style={{
                width: 45,
                height: 5,
                borderRadius: 6,
                backgroundColor: "#b9c1ce",
              }}
            />
          </View>
        </Animated.View>
      </Modal>
    ),
  };
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#e0e5eb",
  },
  text: {
    fontFamily: "JakartaSemi",
    fontSize: 16,
    color: "#101827",
    flexShrink: 1,
    marginRight: "auto",
  },
});
