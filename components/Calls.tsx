import {nativeCallAudio,ringtone} from "../data/callSound";
import {tapData} from "../data/notificationTap";
import {useRouter} from "expo-router";
import { PermissionSheet } from "./PermissionSheet";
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
  Modal,
  Text,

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
  const router = useRouter();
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
      if(c.callee===uid && c.state!=="ringing") ringtone.finish(c.id);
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
    let lastTap="";
    const handle = async (response: import("expo-notifications").NotificationResponse | null) => {
      const id = tapData(response).callId;
      if (!live || typeof id !== "string" || !response) return;
      const action = response.actionIdentifier;
      if(lastTap===id+action)return;
      lastTap=id+action;
      if(action==="fxAnswer"||action==="fxDecline")ringtone.finish(id);
      const {data,error}=await supabase.from("fixora_calls").select("*").eq("id",id).eq("callee",uid).maybeSingle();
      if(!live)return;
      if(error){lastTap="";check();return}
      if(!data)return;
      if(data.state!=="ringing" || Date.parse(data.created_at)+45000<=Date.now()){
        void api?.clearLastNotificationResponseAsync();
        if(!active.current && action!=="fxDecline")
          router.push(("/chat?messageTo="+data.caller) as never);
        return;
      }
      update(data);
      if (action === "fxAnswer" || action === "fxDecline")
        request({id,accept:action === "fxAnswer"});
      void api?.dismissNotificationAsync(response.notification.request.identifier).catch(()=>{});
      void api?.clearLastNotificationResponseAsync();
      check();
    };
    const incoming = api?.addNotificationReceivedListener(n => {
      if (tapData({notification:n}).callId) check();
    });
    const tap = api?.addNotificationResponseReceivedListener(handle);
    if(api) void api.getLastNotificationResponseAsync().then(handle).catch(()=>{});
    const sub = AppState.addEventListener("change",state=>{
      check(state);
      if(state==="active")void api?.getLastNotificationResponseAsync().then(handle).catch(()=>{});
    });
    return () => {
      live = false;
      sub.remove();
      incoming?.remove();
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
    // Keep media setup separate so accepting a call never restarts its tone.
    const audio = nativeCallAudio;
    const remaining = Math.max(1, Math.ceil((Date.parse(call.created_at)+45000-Date.now())/1000));
    if (outgoing) audio?.startRingback("_DTMF_");
    else ringtone.start(call.id,remaining);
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
      if (outgoing) audio?.stopRingback();
      else {
        ringtone.finish(call.id);
        const api=nativePush();
        if(api) void api.getPresentedNotificationsAsync().then(list=>Promise.all(list
          .filter(n=>tapData({notification:n}).callId===call.id)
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
    if (!outgoing) ringtone.finish(call.id);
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
      {uid && <PermissionSheet key={uid} uid={uid} calling={!!call}/>}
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
                    : "Incoming call"}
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
              <View style={s.actions}>
                {(outgoing ? [false] : [false,true]).map(accept => {
                  const label = outgoing ? "Cancel" : accept ? "Answer" : "Reject";
                  return <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                    disabled={pending} style={s.control} onPress={() => answer(accept)}>
                    <View style={[s.circle,{backgroundColor:accept ? "#12b86a" : "#ed364d"}]}>
                      <Ionicons name={accept && call.video ? "videocam" : "call"} size={32}
                        color="white" style={accept ? undefined : {transform:[{rotate:"135deg"}]}}/>
                    </View>
                    <Text style={s.decline}>{label}</Text>
                  </Pressable>
                })}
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
    backgroundColor: "#101a32",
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
  actions: {flexDirection:"row",width:"100%",maxWidth:380,justifyContent:"space-around"},
  control: {alignItems:"center",gap:10,padding:6},
  circle: {width:74,height:74,borderRadius:37,alignItems:"center",justifyContent:"center"},
  decline: { color: "white", fontSize: 15, fontFamily: "JakartaSemi" },
});
