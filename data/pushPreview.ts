import { backgroundRing, stopBackgroundRing } from "./callSound";
import { NativeModules, Platform } from "react-native";
import { supabase } from "../supabase";
import { messagePreview } from "./alerts";
import { activate, currentAccount } from "./device";
import { preferences } from "./localPreferences";

const task = "fixora_private_preview_v1";
export const compact =
  Platform.OS === "android" && NativeModules.FixoraLiveEffects?.pushStyle === 2;

if (compact) {
  const tasks: typeof import("expo-task-manager") = require("expo-task-manager");
  tasks.defineTask<import("expo-notifications").NotificationTaskPayload>(
    task,
    async ({ data, error }) => {
      if (error || !data || !("data" in data)) return;
      let hint;
      try {
        hint = data.data?.dataString
          ? JSON.parse(data.data.dataString)
          : data.data;
      } catch {
        return;
      }
      // Restored Android tasks may carry the original FCM JSON in body.
      if (!hint?.localPreview && typeof hint?.body==="string") {
        try {hint=JSON.parse(hint.body)} catch {return}
      }
      if (!hint) return;
      if (!hint.localPreview) return;
      const soundId = typeof hint.ringAudioId==="string" &&
        /^[a-f0-9-]{36}$/i.test(hint.ringAudioId) ? hint.ringAudioId : null;
      if(soundId && hint.ringAudioEvent==="stop"){
        await stopBackgroundRing(soundId);
        return;
      }
      if (!hint.notificationId && !hint.callId && !soundId) return;
      const sender = typeof hint.sender==="string" && hint.sender.trim() ? hint.sender.trim() : "Brelap";
      const user = (await supabase.auth.getSession()).data.session?.user.id;
      if (
        !user ||
        user !== hint.recipient ||
        (currentAccount() && currentAccount() !== user)
      )
        return;
      if (!currentAccount()) activate(user);
      if(soundId){
        if(hint.ringAudioEvent==="start") await backgroundRing(soundId,user,hint);
        return;
      }
      const api: typeof import("expo-notifications") = require("expo-notifications");
      if (hint.callId) {
        if (Number(hint.expiresAt) <= Date.now()) return;
        // A stalled status request must not consume the entire ringing window.
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),1800);
        const {data:call,error:lookupError}=await supabase.from("fixora_calls")
          .select("state").eq("id",hint.callId).eq("callee",user).abortSignal(controller.signal).maybeSingle();
        clearTimeout(timeout);
        if ((!lookupError && call?.state!=="ringing") || Number(hint.expiresAt)<=Date.now() || currentAccount()!==user)return;
        await api.scheduleNotificationAsync({
          identifier:hint.callId,
          content:{title:sender,body:hint.video?"Incoming video call":"Incoming voice call",
            sticky:true,autoDismiss:false,sound:"default",priority:api.AndroidNotificationPriority.MAX,
            categoryIdentifier:"fixoraCall",
            data:{callId:hint.callId,actions:"fixoraCall",video:!!hint.video,expiresAt:hint.expiresAt}},
          trigger:{channelId:"incoming-calls"}
        });
        return;
      }
      if (typeof hint.commentPreview==="string") {
        await api.scheduleNotificationAsync({
          identifier:hint.notificationId,
          content:{title:sender,body:preferences().preview && hint.commentPreview.trim() || "New comment",
            sound:"default",priority:api.AndroidNotificationPriority.HIGH,categoryIdentifier:"brelapComment",
            data:{notificationId:hint.notificationId,actions:"brelapComment"}},
          trigger:{channelId:"activity"}
        });
        return;
      }
      let body = "New message";
      {
        try {
          const { data: notice } = await supabase
            .from("notifications")
            .select("entity_id,actor_id,source_message_id,is_read")
            .eq("id", hint.notificationId)
            .eq("recipient_id", user)
            .eq("type", "message")
            .maybeSingle();
          if (notice?.is_read) {
            await api.dismissNotificationAsync(hint.notificationId).catch(()=>{});
            return;
          }
          if (!notice?.source_message_id) throw Error("No preview source");
          const { data: row } = await supabase
            .from("messages")
            .select("id,conversation_id,body,sender_id,message_type,deleted_at,created_at,edited_at")
            .eq("conversation_id", notice.entity_id)
            .eq("sender_id", notice.actor_id)
            .eq("id", notice.source_message_id)
            .maybeSingle();
          if (row?.deleted_at) {
            await api.dismissNotificationAsync(hint.notificationId).catch(()=>{});
            return;
          }
          if (row) {
            const text = await require("./chat").decodeBody(
              notice.entity_id,
              row,
            );
            if(currentAccount()!==user)return;
            // A failed local write must not hide a successfully decoded message.
            try { require("./incomingChat").cacheIncoming(user,row,text,hint.notificationId); } catch {}
            body =
              preferences().preview && text && !text.startsWith("🔒")
                ? messagePreview(text).slice(0, 240)
                : "New message";
          }
        } catch {
          /* Keep the private fallback on transient failures. */
        }
      }
      if (currentAccount() !== user) return;
      if (!preferences().preview || !body?.trim()) body = "New message";
      if ((await supabase.auth.getSession()).data.session?.user.id !== user)
        return;
      await api.scheduleNotificationAsync({
        identifier: hint.notificationId,
        content: {
          autoDismiss: false,
          title: sender,
          body,
          sound: "default",
          priority:api.AndroidNotificationPriority.HIGH,
          categoryIdentifier: "fixoraChat",
          data: {
            notificationId: hint.notificationId,
            actions: "fixoraChat",
          },
        },
        trigger: { channelId: "activity" },
      });
    },
  );
}
export async function enablePreviews(api: typeof import("expo-notifications")) {
  if (!compact) return false;
  const tasks: typeof import("expo-task-manager") = require("expo-task-manager");
  if (!(await tasks.isTaskRegisteredAsync(task)))
    await api.registerTaskAsync(task);
  return tasks.isTaskRegisteredAsync(task);
}
