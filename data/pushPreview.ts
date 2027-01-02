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
      if(hint.actions==="fixoraChat" && hint.previewId)hint.notificationId=hint.previewId;
      if (!hint.notificationId && !hint.viewId && !hint.callId && !soundId) return;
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
      if(hint.actions==="brelapView" && typeof hint.viewId==="string" && hint.viewId){
        await api.scheduleNotificationAsync({
          identifier:hint.viewId,
          content:{title:sender,body:hint.viewText?.trim() || "Check your Brelap updates",
            sound:"default",priority:api.AndroidNotificationPriority.HIGH,
            categoryIdentifier:"brelapView",
            data:{notificationId:hint.viewId,actions:"brelapView"}},
          trigger:{channelId:"activity"}
        });
        return;
      }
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
      const presentMessage=(body:string)=>api.scheduleNotificationAsync({
        identifier:hint.notificationId,
        content:{autoDismiss:false,title:sender,body:body.trim()||"New message",sound:"default",
          priority:api.AndroidNotificationPriority.HIGH,categoryIdentifier:"fixoraChat",
          data:{notificationId:hint.notificationId,actions:"fixoraChat"}},
        trigger:{channelId:"activity"}
      });
      if(hint.packet){
        const text=await require("./previewKeys").readPreview(user,hint.packet).catch(()=>undefined);
        if(currentAccount()!==user)return;
        if(text || !preferences().preview){
          await presentMessage(preferences().preview ? messagePreview(text).slice(0,240) : "New message");
          const m=hint.packet;
          if(text && m.id && m.created && currentAccount()===user){
            try {
              require("./incomingChat").cacheIncoming(user,{
                id:m.id,conversation_id:m.thread,sender_id:m.sender,body:m.box,
                created_at:m.created,message_type:m.kind,story_id:m.story
              },text,hint.notificationId);
            }catch{/* A cache write cannot prevent delivery. */}
          }
          return;
        }
        // Even a first-time conversation must remain visible if the OS
        // suspends the process during a network lookup.
        await presentMessage("New message");
      }
      let body = "New message";
      // Read both rows in one authenticated request. No cached notification
      // snapshot or message text is taken from the remote push payload.
      for(let attempt=0;attempt<2;attempt++){
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),2800);
        try {
          const {data:row,error}=await supabase.rpc("brelap_preview_message",{
            notice:hint.notificationId
          }).abortSignal(controller.signal);
          if(currentAccount()!==user)return;
          if(error||!row)throw Error("Preview not ready");
          if(row.dismiss){
            await api.dismissNotificationAsync(hint.notificationId).catch(()=>{});
            return;
          }
          const text=await require("./chat").decodeBody(row.conversation_id,row);
          if(currentAccount()!==user)return;
          if(!text || text.startsWith("🔒"))throw Error("Message unavailable");
          if(preferences().preview)body=messagePreview(text).slice(0,240);
          try { require("./incomingChat").cacheIncoming(user,row,text,hint.notificationId); } catch {}
          break;
        } catch {
          if(!attempt)await new Promise(resolve=>setTimeout(resolve,240));
        } finally {clearTimeout(timeout)}
      }
      if (currentAccount() !== user) return;
      if (!preferences().preview || !body?.trim()) body = "New message";
      if ((await supabase.auth.getSession()).data.session?.user.id !== user)
        return;
      await presentMessage(body);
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
