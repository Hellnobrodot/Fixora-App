import { nativePush } from "../data/push";
import { Image } from "./DeviceImage";
import { Dialog as Alert } from "./Dialogs";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AppState,
  Animated,
  PanResponder,
  useWindowDimensions,
  Modal,
  Text,
  Vibration,
  View,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { NativeMedia } from "./NativeMedia";
import { identitySource } from "./identity";
import { Pressable } from "./TouchFeedback";

type Call = {
  parent_id?: string | null;
  id: string;
  caller: string;
  callee: string;
  created_at: string;
  video: boolean;
  state: "ringing" | "accepted" | "declined" | "cancelled" | "ended";
};
type Peer = {
  id: string;
  full_name?: string;
  username?: string;
  avatar_url?: string;
};
const Dial = createContext<(peer: Peer, video: boolean) => void>(() => {});
export const useDial = () => useContext(Dial);
export function Calls({ children }: React.PropsWithChildren) {
  const uid = useAuth().session?.user.id;
  const [call, set] = useState<Call | null>(null),
    [peer, identify] = useState<Peer>(),
    [pending, wait] = useState(false);
  const [requested, request] = useState<{id:string; accept:boolean} | null>(null);
  const audioJoin = useRef<string | null>(null);
  const active = useRef<Call | null>(null),
    answering = useRef<string | null>(null),
    starting = useRef(false);
  const sync = useCallback((c: Call | null) => {
    active.current = c;
    set(c);
  }, []);
  const update = useCallback(
    (c: Call) => {
      if (!uid || !c || ![c.caller, c.callee].includes(uid)) return;
      const old = active.current;
      if (
        !old &&
        !starting.current &&
        Date.parse(c.created_at) > Date.now() - 45000 &&
        c.callee === uid &&
        c.state === "ringing" &&
        AppState.currentState === "active"
      ) {
        sync(c);
        identify({ id: c.caller });
        void supabase
          .from("profiles")
          .select("id,full_name,username,avatar_url")
          .eq("id", c.caller)
          .maybeSingle()
          .then(({ data }) => {
            if (data && active.current?.id === c.id) identify(data);
          });
      } else if (old?.id === c.id && old.state !== c.state) {
        if (c.state === "accepted") {
          // Another device may have answered. Only the accepting phone opens media.
          if (c.caller === uid) sync(c);
          else if (answering.current !== c.id) sync(null);
        } else if (c.state !== "ringing") {
          sync(null);
          if (c.state === "declined") Alert.alert("Call declined");
        }
      }
    },
    [uid, sync],
  );
  useEffect(() => {
    sync(null);
    if (!uid) return;
    let live = true;
    function check(state = AppState.currentState) {
      if (state !== "active") return;
      const existing = active.current;
      if (existing) {
        void supabase
          .from("fixora_calls")
          .select("*")
          .eq("id", existing.id)
          .maybeSingle()
          .then(({ data }) => {
            if (live && data && active.current?.id === existing.id)
              update(data);
          });
        return;
      }
      void supabase
        .from("fixora_calls")
        .select("*")
        .eq("callee", uid)
        .eq("state", "ringing")
        .gte("created_at", new Date(Date.now() - 44000).toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => {
          if (live && data) update(data);
        });
    }
    const ch = supabase
      .channel("phone-" + uid)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fixora_calls" },
        (p) => {
          if (live && p.eventType !== "DELETE") update(p.new as Call);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") check();
      });
    check();
    // A notification is only a wake-up hint. Recheck the signed-in callee and expiry.
    const api = nativePush();
    const handle = (response: import("expo-notifications").NotificationResponse | null) => {
      const id = response?.notification.request.content.data.callId;
      if (!live || typeof id !== "string" || !response) return;
      const action = response.actionIdentifier;
      if (action === "fxAnswer" || action === "fxDecline")
        request({id,accept:action === "fxAnswer"});
      void api?.dismissNotificationAsync(response.notification.request.identifier).catch(()=>{});
      void api?.clearLastNotificationResponseAsync();
      check();
    };
    const tap = api?.addNotificationResponseReceivedListener(handle);
    if(api) void api.getLastNotificationResponseAsync().then(handle).catch(()=>{});
    const sub = AppState.addEventListener("change", check);
    return () => {
      live = false;
      sub.remove();
      tap?.remove();
      void supabase.removeChannel(ch);
    };
  }, [uid, update, sync]);
  const dial = useCallback(
    async (person: Peer, video: boolean) => {
      if (!uid || active.current || starting.current) return;
      starting.current = true;
      identify(person);
      const { data, error } = await supabase.rpc("fixora_ring", {
        peer: person.id,
        is_video: video,
      });
      starting.current = false;
      if (error || !data)
        return Alert.alert(
          "Couldn’t start call",
          error?.message || "Try again",
        );
      sync(data);
    },
    [uid, sync],
  );
  const outgoing = call?.caller === uid;
  useEffect(() => {
    if (!call || call.state !== "ringing") return;
    if (!outgoing) Vibration.vibrate([0, 400, 250, 400, 1300], true);
    const poll = setInterval(() => {
      void supabase
        .from("fixora_calls")
        .select("*")
        .eq("id", call.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data && active.current?.id === call.id) update(data);
        });
    }, 2600);
    const timer = setTimeout(
      () => {
        if (
          answering.current !== call.id &&
          active.current?.id === call.id &&
          active.current?.state === "ringing"
        ) {
          sync(null);
          if (outgoing) Alert.alert("No answer", "The call timed out.");
        }
      },
      Math.max(0, Date.parse(call.created_at) + 45000 - Date.now()),
    );
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      if (!outgoing) {
        Vibration.cancel();
        const api=nativePush();
        if(api) void api.getPresentedNotificationsAsync().then(list=>Promise.all(list
          .filter(n=>n.request.content.data?.callId===call.id)
          .map(n=>api.dismissNotificationAsync(n.request.identifier)))).catch(()=>{});
      }
    };
  }, [call, outgoing, update, sync]);
  useEffect(() => {
    if (!requested || pending || !call || call.id !== requested.id ||
        call.callee !== uid || call.state !== "ringing") return;
    request(null);
    if (Date.parse(call.created_at) > Date.now()-45000) void answer(requested.accept);
  }, [call,uid,pending,requested]);
  async function answer(accept: boolean, audioOnly = false) {
    if (!call || pending || answering.current) return;
    if (accept) {
      answering.current = call.id;
      audioJoin.current = audioOnly ? call.id : null;
    }
    wait(true);
    const { data, error } = await supabase.rpc("fixora_answer", {
      call_id: call.id,
      decision: accept ? "accepted" : outgoing ? "cancelled" : "declined",
    });
    answering.current = null;
    wait(false);
    if (active.current?.id !== call.id || active.current.state !== "ringing")
      return;
    if (error) {
      sync(null);
      Alert.alert("Call unavailable", "The call may have ended.");
      return;
    }
    if (accept && data?.state === "accepted") sync(data);
    else update(data);
  }
  return (
    <Dial.Provider value={dial}>
      {children}
      {call && (
        <Modal
          animationType="slide"
          visible
          statusBarTranslucent
          onRequestClose={() => {
            if (call.state === "ringing") void answer(false);
          }}
        >
          {call.state === "accepted" ? (
            <NativeMedia
              key={call.id}
              room={call.id}
              root={call.parent_id || call.id}
              uid={uid!}
              peer={peer || { id: outgoing ? call.callee : call.caller }}
              caller={outgoing}
              audioOnly={audioJoin.current === call.id}
              video={call.video}
              finish={() => sync(null)}
            />
          ) : (
            <View style={s.screen}>
              <Text style={s.kind}>
                {outgoing
                  ? "Calling…"
                  : (call.parent_id ? "Group " : "") +
                    (call.video ? "Video call" : "Voice call")}
              </Text>
              <Text numberOfLines={2} adjustsFontSizeToFit style={s.name}>
                {peer?.full_name || peer?.username || "Brelap member"}
              </Text>
              {!!peer?.username && <Text style={s.kind}>@{peer.username}</Text>}
              <View style={s.portrait}>
                {peer?.avatar_url ? (
                  <Image
                    resizeMode="contain"
                    source={identitySource(peer.avatar_url)}
                    style={{ height: "100%", width: "100%", borderRadius: 36 }}
                  />
                ) : (
                  <Ionicons name="person-circle" size={160} color="#baadfc" />
                )}
              </View>
              <Text style={s.kind}>
                {call.parent_id
                  ? "You’re invited to a group call"
                  : outgoing
                    ? call.video
                      ? "Video call"
                      : "Voice call"
                    : "The caller can invite up to four guests"}
              </Text>
              {!outgoing && call.video && (
                <Pressable
                  disabled={pending}
                  accessibilityRole="button"
                  onPress={() => answer(true, true)}
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    alignItems: "center",
                    padding: 10,
                  }}
                >
                  <Ionicons
                    name="videocam-off-outline"
                    size={20}
                    color="white"
                  />
                  <Text style={s.decline}>Join audio only</Text>
                </Pressable>
              )}
              {!outgoing && (
                <Slide
                  pending={pending}
                  video={call.video}
                  answer={() => answer(true)}
                />
              )}
              <Pressable
                accessibilityLabel={outgoing ? "Cancel call" : "Decline"}
                disabled={pending}
                style={s.end}
                onPress={() => answer(false)}
              >
                <Ionicons
                  name="call"
                  size={24}
                  color="white"
                  style={{ transform: [{ rotate: "135deg" }] }}
                />
                <Text style={s.decline}>{outgoing ? "Cancel" : "Decline"}</Text>
              </Pressable>
            </View>
          )}
        </Modal>
      )}
    </Dial.Provider>
  );
}

function Slide({
  answer,
  pending,
  video,
}: {
  answer: () => void;
  pending: boolean;
  video: boolean;
}) {
  const offset = useRef(new Animated.Value(0)).current;
  const width = Math.min(useWindowDimensions().width - 48, 370);
  const travel = width - 64;
  function reset() {
    Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start();
  }
  const responder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !pending,
        onPanResponderMove: (_, g) =>
          offset.setValue(Math.min(travel, Math.max(0, g.dx))),
        onPanResponderRelease: (_, g) => {
          if (g.dx >= travel * 0.72) {
            offset.setValue(travel);
            answer();
          } else reset();
        },
        onPanResponderTerminate: reset,
      }),
    [pending, travel, answer],
  );
  return (
    <View
      style={[s.track, { width }]}
      accessible
      accessibilityLabel="Answer call"
      accessibilityRole="button"
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={() => {
        if (!pending) answer();
      }}
    >
      <Text style={s.decline}>
        {pending ? "Connecting…" : "Slide to answer   ››"}
      </Text>
      <Animated.View
        {...responder.panHandlers}
        style={[s.thumb, { transform: [{ translateX: offset }] }]}
      >
        <Ionicons
          name={video ? "videocam" : "call"}
          size={26}
          color="#139d63"
        />
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#16132c",
    paddingTop: 64,
    paddingBottom: 34,
    paddingHorizontal: 24,
    alignItems: "center",
    gap: 12,
  },
  kind: {
    color: "#ccc7e4",
    fontFamily: "JakartaSemi",
    fontSize: 14,
    textAlign: "center",
  },
  name: {
    color: "white",
    fontSize: 30,
    fontFamily: "JakartaBold",
    textAlign: "center",
  },
  portrait: {
    flex: 1,
    width: "100%",
    maxWidth: 400,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 38,
  },
  track: {
    height: 64,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#37314d",
  },
  thumb: {
    position: "absolute",
    left: 5,
    width: 54,
    height: 54,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
  },
  end: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingHorizontal: 22,
    paddingVertical: 13,
    backgroundColor: "#d93c54",
    borderRadius: 32,
  },
  decline: { color: "white", fontSize: 15, fontFamily: "JakartaSemi" },
});
