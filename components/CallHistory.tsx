import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
import { describeCall, type CallRecord } from "../data/callTimeline";
import { Pressable } from "./TouchFeedback";
import { useDial } from "./Calls";
export function useCallHistory(peer?: string, active = true) {
  const [rows, set, , uid] = useCachedRows<CallRecord>("call-history:" + peer);
  useEffect(() => {
    if (!active || !peer || !uid || peer === uid) return;
    let live = true,
      sequence = 0;
    const refresh = async () => {
      const current = ++sequence;
      const { data } = await supabase
        .from("chat_call_history")
        .select("*")
        .or(
          "and(caller.eq." +
            uid +
            ",callee.eq." +
            peer +
            "),and(caller.eq." +
            peer +
            ",callee.eq." +
            uid +
            ")",
        )
        .order("created_at", { ascending: false })
        .limit(500);
      if (live && data && current === sequence) set(data);
    };
    void refresh();
    const channel = supabase
      .channel("calls-chat-" + peer + "-" + Date.now())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_call_history" },
        refresh,
      )
      .subscribe();
    const t = setInterval(refresh, 30000);
    return () => {
      live = false;
      clearInterval(t);
      void supabase.removeChannel(channel);
    };
  }, [peer, active, uid, set]);
  return peer && uid
    ? rows.filter(
        (r) =>
          (r.caller === uid && r.callee === peer) ||
          (r.callee === uid && r.caller === peer),
      )
    : [];
}
export function CallCard({
  call,
  user,
  peer,
}: {
  call: CallRecord;
  user: string;
  peer?: {
    id: string;
    full_name?: string;
    username?: string;
    avatar_url?: string;
  };
}) {
  const dial = useDial(),
    [now, tick] = useState(Date.now);
  useEffect(() => {
    if (call.state !== "ringing") return;
    const delay = Date.parse(call.created_at) + 45000 - Date.now();
    if (delay > 0) {
      const t = setTimeout(() => tick(Date.now()), delay + 30);
      return () => clearTimeout(t);
    }
  }, [call]);
  const { mine, missed, detail } = describeCall(call, user, now);
  const color = missed && !mine ? "#cb213f" : "#25282d";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={"Call back · " + detail}
      onPress={() =>
        dial(peer || { id: mine ? call.callee : call.caller }, call.video)
      }
      style={{
        alignSelf: mine ? "flex-end" : "flex-start",
        backgroundColor: mine ? "#deecff" : "white",
        borderRadius: 18,
        padding: 11,
        width: 238,
        maxWidth: "88%",
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
      }}
    >
      <View
        style={{
          borderRadius: 24,
          backgroundColor: mine ? "#ffffffa8" : "#f0f1f4",
          padding: 11,
        }}
      >
        <Ionicons
          name={call.video ? "videocam" : "call"}
          size={21}
          color={color}
        />
        <Ionicons
          name={mine ? "arrow-up" : "arrow-down"}
          size={13}
          color={color}
          style={{
            position: "absolute",
            right: 3,
            top: 3,
            transform: [{ rotate: "45deg" }],
          }}
        />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontFamily: "JakartaBold", fontSize: 15, color }}>
          {call.video ? "Video call" : "Voice call"}
        </Text>
        <Text
          style={{ fontSize: 13, color: missed && !mine ? color : "#515866" }}
        >
          {detail}
        </Text>
      </View>
      <Text style={{ fontSize: 11, color: "#586271", alignSelf: "flex-end" }}>
        {new Date(call.created_at).toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </Text>
    </Pressable>
  );
}
