import {Image} from "./DeviceImage"
import {Dialog as Alert} from "./Dialogs"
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
  const active = useRef<Call | null>(null),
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
        if (c.state === "accepted") sync(c);
        else if (c.state !== "ringing") {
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
    function check() {
      if (AppState.currentState !== "active" || active.current) return;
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
    const sub = AppState.addEventListener("change", check);
    return () => {
      live = false;
      sub.remove();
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
    const timer = setTimeout(() => {
      if (active.current?.state === "ringing") {
        sync(null);
        if (outgoing)
          Alert.alert(
            "No answer",
            "The other person needs Fixora open with calling enabled.",
          );
      }
    }, 45000);
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      if (!outgoing) Vibration.cancel();
    };
  }, [call, outgoing, update, sync]);
  async function answer(accept: boolean) {
    if (!call || pending) return;
    wait(true);
    const { data, error } = await supabase.rpc("fixora_answer", {
      call_id: call.id,
      decision: accept ? "accepted" : outgoing ? "cancelled" : "declined",
    });
    wait(false);
    if (error) {
      sync(null);
      Alert.alert("Call unavailable", "The call may have ended.");
      return;
    }
    update(data);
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
              room={call.id}
              caller={outgoing}
              video={call.video}
              finish={() => sync(null)}
            />
          ) : (
            <View style={s.screen}>
              <Text style={{ color: "#d5e3ff", fontWeight: "700" }}>
                FIXORA · {call.video ? "VIDEO" : "VOICE"}
              </Text>
              <View style={{ alignItems: "center", gap: 15 }}>
                {peer?.avatar_url ? (
                  <Image
                    source={identitySource(peer.avatar_url)}
                    style={{ width: 118, height: 118, borderRadius: 60 }}
                  />
                ) : (
                  <Ionicons name="person-circle" size={116} color="#a1c3ff" />
                )}
                <Text
                  style={{ color: "white", fontWeight: "700", fontSize: 28 }}
                >
                  {peer?.full_name || peer?.username || "Fixora member"}
                </Text>
                <Text style={{ color: "#d6e6ff", fontSize: 17 }}>
                  {outgoing
                    ? "Calling…"
                    : "Incoming " + (call.video ? "video" : "voice") + " call"}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 78 }}>
                <Pressable
                  accessibilityLabel={outgoing ? "Cancel call" : "Decline"}
                  disabled={pending}
                  style={s.end}
                  onPress={() => answer(false)}
                >
                  <Ionicons
                    name="call"
                    size={28}
                    color="white"
                    style={{ transform: [{ rotate: "135deg" }] }}
                  />
                </Pressable>
                {!outgoing && (
                  <Pressable
                    accessibilityLabel="Answer"
                    disabled={pending}
                    style={[s.end, { backgroundColor: "#16af72" }]}
                    onPress={() => answer(true)}
                  >
                    <Ionicons
                      name={call.video ? "videocam" : "call"}
                      size={29}
                      color="white"
                    />
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </Modal>
      )}
    </Dial.Provider>
  );
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#102954",
    paddingVertical: 80,
    justifyContent: "space-between",
    alignItems: "center",
  },
  end: {
    height: 68,
    width: 68,
    borderRadius: 34,
    backgroundColor: "#ec4655",
    justifyContent: "center",
    alignItems: "center",
  },
});
