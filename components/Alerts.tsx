import { Dialog } from "./Dialogs";
import {tapData} from "../data/notificationTap";
import {registrationDelay} from "../data/registrationDelay";
import {cachedActivity} from "../data/screenCache";
import {allowBanner} from "../data/localPreferences"
import {useUpdateReader} from "./UpdateReader";
import { Image } from "./DeviceImage";
import { useEffect, useState } from "react";
import { Pressable } from "./TouchFeedback";
import { AppState, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRootNavigationState, useRouter } from "expo-router";
import A, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import {
  addComment,
  sendConversationMessage,
  getMySettings,
  updateNotificationRead,
} from "../data/fixoraRepository";
import { type Notice, plainNotice, noticeTitle, target, showAlert } from "../data/alerts";
import { registerPush, nativePush } from "../data/push";
import { FilledIcon } from "./FilledIcon";
export function Alerts() {
  const { session } = useAuth(),
    uid = session?.user.id,
    ready = !!useRootNavigationState()?.key,
    readUpdate=useUpdateReader(), router = useRouter(),
    insets = useSafeAreaInsets();
  const [notice, set] = useState<
    (Notice & { photo?: string; person?: string }) | null
  >(null);
  function open(n: Notice) {
    set(null);
    void updateNotificationRead(n.id, true).catch(() => {});
    if(target(n)==="/notifications")readUpdate(n);else router.push(target(n) as never);
  }
  useEffect(() => {
    set(null);
    if (!uid || !ready) return;
    let live = true;
    const channel = supabase
      .channel("activity-" + uid)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: "recipient_id=eq." + uid,
        },
        async (payload) => {
          const n = payload.new as Notice;
          if (
            !live ||
            n.type === "message" ||
            n.entity_type === "conversation" ||
            n.recipient_id !== uid ||
            AppState.currentState !== "active"
          )
            return;
          const settings = await getMySettings().catch(() => null);
          if(n.entity_type==="welcome") return;
          if (!live || !allowBanner(n.type,n.entity_type) || !showAlert(n, settings)) return;
          if (
            n.actor_id &&
            ["like", "follow", "comment", "reply", "repost"].includes(n.type)
          ) {
            const { data } = await supabase
              .from("profiles")
              .select("full_name,username,avatar_url")
              .eq("id", n.actor_id)
              .maybeSingle();
            if (live)
              set({
                ...n,
                person: data?.full_name || "Brelap member",
                photo: data?.avatar_url,
              });
          } else set(n);
        },
      )
      .subscribe();
    const api = nativePush();
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts=0;
    let running=false;
    let registeredAt=0;
    const refreshPhone = async () => {
      if(!live || !api || running) return;
      running=true;
      clearTimeout(retry);
      try {
        if(await registerPush(uid)) registeredAt=Date.now();
        else if(live && (await api.getPermissionsAsync()).granted) {
          // Session restoration or a permission change can race the first attempt.
          // Retry granted phones only, without presenting another permission prompt.
          if(live && AppState.currentState==="active")
            retry=setTimeout(refreshPhone,registrationDelay(attempts++));
          return;
        }
        attempts=0;
      } catch {
        if(live && AppState.currentState==="active") retry=setTimeout(refreshPhone,registrationDelay(attempts++));
      } finally { running=false; }
    };
    void refreshPhone();
    const resume=AppState.addEventListener("change", state=>{
      if(state==="active") {
        void api?.getLastNotificationResponseAsync().then(handle).catch(()=>{});
        if(Date.now()-registeredAt>300000) void refreshPhone();
      }
    });
    let last = "";
    const handle = async (
      r: import("expo-notifications").NotificationResponse | null,
    ) => {
      if(!live || !r)return;
      const payload = tapData(r);
      if (live && payload?.recipient === uid && typeof payload.room === "string" && /^[0-9a-f-]{36}$/.test(payload.room)) {
        if(last === r?.notification.request.identifier) return;
        last = r!.notification.request.identifier;
        void api?.clearLastNotificationResponseAsync();
        router.push(("/community?group=" + payload.room) as never);
        return;
      }
      const id = payload?.notificationId;
      if (typeof id !== "string" || id === last) return;
      last = id;
      const cached = cachedActivity(uid,id);
      if(live && cached && !r.actionIdentifier?.startsWith("comment") && !r.actionIdentifier?.startsWith("fx")){
        void api?.clearLastNotificationResponseAsync();
        return open(cached);
      }
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("id", id)
        .eq("recipient_id", uid)
        .maybeSingle();
      if (live && data && (data.type !== "message" || data.entity_type === "conversation")) {
        void api?.clearLastNotificationResponseAsync();
        const action = r?.actionIdentifier;
        if((action==="commentRead" || action==="commentMute") && data.source_comment_id){
          try{
            if(action==="commentMute"){
              const {error}=await supabase.rpc("brelap_mute_comments",{notice_id:id});
              if(error)throw error;
            }
            await updateNotificationRead(id,true);
            await api?.dismissNotificationAsync(r.notification.request.identifier);
          }catch{if(live)open(data)}
          return;
        }
        if (action==="commentReply" && data.entity_type==="post" && data.source_comment_id) {
          const body=r.userText?.trim();
          if(!body)return open(data);
          try {
            await addComment(data.entity_id,body,data.source_comment_id);
          } catch {
            Dialog.alert("Reply couldn’t be sent","Open the post to try again.");
            return open(data);
          }
          await updateNotificationRead(id,true).catch(()=>{});
          await api?.dismissNotificationAsync(r.notification.request.identifier).catch(()=>{});
          return;
        }
        if (data.type === "message" && data.entity_id && r && action?.startsWith("fx")) {
          try {
            if (action === "fxMute") {
              const {error} = await supabase.rpc("fixora_mute_chat_alerts",{thread:data.entity_id});
              if(error) throw error;
            } else if (action === "fxRead" || action === "fxReply") {
              if(action === "fxReply") {
                const reply = r.userText?.trim();
                if(!reply) return open(data);
                await sendConversationMessage(data.entity_id,reply);
              }
              const {error} = await supabase.rpc("fixora_receipt",{thread:data.entity_id,stamp:data.created_at,seen:true});
              if(error) throw error;
            }
            await updateNotificationRead(id,true);
            await api?.dismissNotificationAsync(r.notification.request.identifier);
          } catch {
            if(live) open(data);
          }
          return;
        }
        open(data);
      } else if(live) {
        last="";
        router.push("/notifications");
      }
    };
    const taps = api?.addNotificationResponseReceivedListener(handle);
    const refresh = api?.addPushTokenListener(() => {
      void refreshPhone();
    });
    if (api)
      void api
        .getLastNotificationResponseAsync()
        .then(handle)
        .catch(() => {});
    return () => {
      live = false;
      clearTimeout(retry);
      resume.remove();
      taps?.remove();
      refresh?.remove();
      void supabase.removeChannel(channel);
    };
  }, [uid,ready]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => set(null), 4800);
    return () => clearTimeout(id);
  }, [notice]);
  if (!notice || notice.recipient_id !== uid) return null;
  return (
    <A.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutUp.duration(180)}
      style={{
        position: "absolute",
        zIndex: 100,
        top: insets.top + 10,
        left: 14,
        right: 14,
        backgroundColor: "#171717",
        padding: 16,
        borderRadius: 20,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
      }}
    >
      {notice.photo ? (
        <Image
          source={{ uri: notice.photo }}
          style={{ height: 40, width: 40, borderRadius: 20 }}
        />
      ) : (
        <FilledIcon
          name={
            notice.type === "like"
              ? "heart"
              : notice.type === "follow"
                ? "person-add"
                : "chatbubble"
          }
          color="white"
          size={24}
        />
      )}
      <Pressable style={{ flex: 1 }} onPress={() => open(notice)}>
        <Text style={{ color: "white", fontFamily: "JakartaBold" }}>
          {notice.person
            ? plainNotice(notice.person, "Brelap member") + " · " + noticeTitle(notice)
            : noticeTitle(notice)}
        </Text>
        {!!notice.message && (
          <Text numberOfLines={2} style={{ color: "white" }}>
            {plainNotice(notice.message)}
          </Text>
        )}
      </Pressable>
      {!!notice.item_image && (
        <Pressable onPress={() => open(notice)}>
          <Image
            source={{ uri: notice.item_image }}
            style={{
              width: 46,
              height: 46,
              borderRadius: 10,
              backgroundColor: "white",
            }}
            resizeMode="contain"
          />
        </Pressable>
      )}
      <Pressable
        onPress={() => set(null)}
        hitSlop={12}
        accessibilityLabel="Dismiss"
      >
        <FilledIcon name="close" color="white" />
      </Pressable>
    </A.View>
  );
}
