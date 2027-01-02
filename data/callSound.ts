import { AppState, NativeModules, Platform } from "react-native";
import { createRingSession, ringPattern } from "./ringSession";
import { currentAccount, onAccount } from "./device";
import { supabase } from "../supabase";

export const nativeCallAudio = (Platform.OS==="android" || Platform.OS==="ios") &&
  NativeModules.InCallManager ? require("react-native-incall-manager").default : null;
export const backgroundRingAvailable = Platform.OS==="android" &&
  typeof NativeModules.InCallManager?.startRingtoneWithVibration==="function";

export const ringtone=createRingSession({
  play(seconds,vibrate) {
    nativeCallAudio?.startRingtone("_DEFAULT_",vibrate ? ringPattern(seconds) : null,"default",seconds);
  },
  stop(){ nativeCallAudio?.stopRingtone(); },
});
onAccount(()=>ringtone.stop());

async function remaining(id:string) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),3500);
  try {
    const {data,error}=await supabase.rpc("brelap_ringing_seconds",{call_id:id})
      .abortSignal(controller.signal);
    return error ? null : Number(data);
  } catch {return null}
  finally { clearTimeout(timer); }
}

type CallHint = { nativeCard?:boolean; sender?:string; video?:boolean; expiresAt?:number };
type Alerts = typeof import("expo-notifications");
const wait = (ms:number) => new Promise(resolve=>setTimeout(resolve,ms));

export async function stopBackgroundRing(id:string){
  ringtone.finish(id);
  const api:Alerts=require("expo-notifications");
  await api.dismissNotificationAsync(id).catch(()=>{});
}

// Use the original notification tag so concurrent deliveries cannot leave two
// cards. The fallback uses the persisted Answer/Decline category, without
// re-entering the CallStyle builder that may have failed on this device.
async function ensureCallCard(api:Alerts,id:string,hint:CallHint,live:()=>boolean){
  await wait(650);
  if(!live())return;
  const visible=await api.getPresentedNotificationsAsync().catch(()=>[]);
  if(visible.some(n=>n.request.identifier===id && n.request.content.title?.trim()))return;
  if(!live() || (await remaining(id))===0 || !live())return;
  await api.scheduleNotificationAsync({
    identifier:id,
    content:{
      title:hint.sender?.trim()||"Brelap",
      body:hint.video?"Incoming video call":"Incoming voice call",
      priority:api.AndroidNotificationPriority.MAX,
      sticky:true,autoDismiss:false,categoryIdentifier:"fixoraCall",
      data:{ringId:id,actions:"fixoraCall",video:!!hint.video,expiresAt:hint.expiresAt},
      sound:"default"
    },
    trigger:{channelId:"incoming-calls"}
  });
  if(!live())await api.dismissNotificationAsync(id).catch(()=>{});
}

// Keep ringing bounded by the server's call state even if Android loses a
// stop signal. A foreground call takes ownership when the app opens.
export async function backgroundRing(id:string,uid:string,hint:CallHint={}){
  const eligible=()=>backgroundRingAvailable && currentAccount()===uid &&
    AppState.currentState!=="active";
  if(!eligible() || ringtone.current())return;
  const api:Alerts=require("expo-notifications");
  const [allowed,standard,voice]=await Promise.all([
    api.getPermissionsAsync(),api.getNotificationChannelAsync("incoming-calls"),
    api.getNotificationChannelAsync("brelap-voice-v2"),
  ]);
  if(!allowed.granted || [standard,voice].some(c=>c &&
      (c.importance<api.AndroidImportance.DEFAULT || c.sound===null)))return;
  await ringtone.wake(id,async()=> (await remaining(id)) ?? 0,eligible,
    (voice ?? standard)?.enableVibrate ?? true);
  const live=()=>ringtone.current()===id && eligible();
  if(!live())return;
  if(hint.nativeCard)await ensureCallCard(api,id,hint,live).catch(()=>{});
  while(live()){
    await wait(2500);
    if(live() && await remaining(id)===0)ringtone.finish(id);
  }
  if(hint.nativeCard && ringtone.current()!==id)
    await api.dismissNotificationAsync(id).catch(()=>{});
}
