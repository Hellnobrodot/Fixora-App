import {Switch} from "./GlassSwitch";
import { Composer } from "./Composer";
import { useEffect, useState, useRef } from "react";
import { View, Text,  StyleSheet } from "react-native";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { Ionicons } from "@expo/vector-icons";
import LottieView from "lottie-react-native";
import { Dialog } from "./Dialogs";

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
export function useInboxControls(uid: string, focused: boolean) {
  const [blocks, set] = useState<Record<string, "mine" | "other">>({}),
    [menu, open] = useState<any>(null);
  useEffect(() => {
    set({});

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
        set(previous=>Object.keys(previous).length===Object.keys(b).length&&
          Object.keys(b).every(id=>b[id]===previous[id])?previous:b);
      }
    }
    refresh();
    const timer = setInterval(refresh, 12000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [uid, focused]);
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
  const dismiss = () => open(null);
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
    open,
    sheet: menu?.peer && (
      <Composer fit close={dismiss}>
        <Text style={[s.text, { fontSize: 17, paddingVertical: 12 }]}>
          {menu.name}
        </Text>
        {row("pin", menu.pinned ? "Unpin chat" : "Pin chat", menu.pin)}
        {row("person", "View profile", menu.profile)}
        {blocks[menu.peer] !== "other" &&
          row("ban", blocks[menu.peer] ? "Unblock" : "Block this person", () =>
            block(menu.peer),
          )}
      </Composer>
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
const controls = {
  show_online: "Show when I’m online",
  show_seen: "Show last seen",
  allow_chats: "Receive direct messages",
  allow_voice: "Receive voice calls",
  allow_video: "Receive video calls",
};

export function InboxPrivacy({ uid }: { uid: string }) {
  const [prefs, set] = useState<Record<string, boolean>>(),
    [busy, wait] = useState(false),
    locked = useRef(false);
  useEffect(() => {
    let live = true;
    supabase
      .from("inbox_controls")
      .select("*")
      .eq("owner_id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (live && !error) set(data || {});
      });
    return () => {
      live = false;
    };
  }, [uid]);
  async function toggle(key: string, value: boolean) {
    if (!prefs || locked.current || value === (prefs[key] !== false)) return;
    locked.current = true;
    wait(true);
    set({ ...prefs, [key]: value });
    try {
      const { error } = await supabase
        .from("inbox_controls")
        .upsert({ owner_id: uid, [key]: value });
      if (error) throw error;
    } catch {
      set(prefs);
      Dialog.alert(
        "Could not save privacy setting",
        "Check your connection and try again.",
      );
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  return (
    <>
      {Object.entries(controls).map(([key, title]) => (
        <View key={key} style={s.row}>
          <Text style={[s.text, { fontSize: 14 }]}>{title}</Text>
          {prefs ? (
            <Switch
              accessibilityLabel={title}
              trackColor={{ true: "#2D7FF9" }}
              disabled={busy}
              value={prefs[key] !== false}
              onValueChange={(v) => toggle(key, v)}
            />
          ) : (
            <Text>—</Text>
          )}
        </View>
      ))}
    </>
  );
}
