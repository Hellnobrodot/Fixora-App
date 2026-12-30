import {allowBanner} from "../data/localPreferences"
import { Image } from "./DeviceImage";
import { useEffect, useState } from "react";
import { Pressable } from "./TouchFeedback";
import { AppState, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import A, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import {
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
    router = useRouter(),
    insets = useSafeAreaInsets();
  const [notice, set] = useState<
    (Notice & { photo?: string; person?: string }) | null
  >(null);
  function open(n: Notice) {
    set(null);
    void updateNotificationRead(n.id, true).catch(() => {});
    router.push(target(n) as never);
  }
  useEffect(() => {
    set(null);
    if (!uid) return;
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
                person: data?.full_name || "Fixora member",
                photo: data?.avatar_url,
              });
          } else set(n);
        },
      )
      .subscribe();
    const api = nativePush();
    void registerPush(uid).catch(() => {});
    let last = "";
    const handle = async (
      r: import("expo-notifications").NotificationResponse | null,
    ) => {
      const id = r?.notification.request.content.data.notificationId;
      if (typeof id !== "string" || id === last) return;
      last = id;
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("id", id)
        .eq("recipient_id", uid)
        .maybeSingle();
      if (live && data && (data.type !== "message" || data.entity_type === "conversation")) {
        void api?.clearLastNotificationResponseAsync();
        const action = r?.actionIdentifier;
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
      }
    };
    const taps = api?.addNotificationResponseReceivedListener(handle);
    const refresh = api?.addPushTokenListener(() => {
      void registerPush(uid).catch(() => {});
    });
    if (api)
      void api
        .getLastNotificationResponseAsync()
        .then(handle)
        .catch(() => {});
    return () => {
      live = false;
      taps?.remove();
      refresh?.remove();
      void supabase.removeChannel(channel);
    };
  }, [uid]);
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
            ? plainNotice(notice.person, "Fixora member") + " · " + noticeTitle(notice)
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
