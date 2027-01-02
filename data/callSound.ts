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

type CallHint = { localCard?:boolean; nativeCard?:boolean; sender?:string; video?:boolean; expiresAt?:number };
type Alerts = typeof import("expo-notifications");
const wait = (ms:number) => new Promise(resolve=>setTimeout(resolve,ms));

export async function stopBackgroundRing(id:string){
  pending.delete(id);
  ringtone.finish(id);
  const api:Alerts=require("expo-notifications");
  await api.dismissNotificationAsync(id).catch(()=>{});
}

// Use the original notification tag so concurrent deliveries cannot leave two
// cards. The fallback uses the persisted Answer/Decline category, without
// re-entering the CallStyle builder that may have failed on this device.
async function ensureCallCard(api:Alerts,id:string,hint:CallHint,live:()=>boolean){
  if(!hint.localCard)await wait(650);
  if(!live())return;
  const visible=hint.localCard ? [] : await api.getPresentedNotificationsAsync().catch(()=>[]);
  if(visible.some(n=>n.request.identifier===id && n.request.content.title?.trim()))return;
  if(!live())return;
  await api.scheduleNotificationAsync({
    identifier:id,
    content:{
      title:hint.sender?.trim()||"Brelap",
      body:hint.video?"Incoming video call":"Incoming voice call",
      priority:api.AndroidNotificationPriority.MAX,
      sticky:false,autoDismiss:true,categoryIdentifier:"fixoraCall",
      data:{ringId:id,actions:"fixoraCall",video:!!hint.video,expiresAt:hint.expiresAt},
      sound:"default"
    },
    trigger:{channelId:"incoming-calls"}
  });
  if(!live())await api.dismissNotificationAsync(id).catch(()=>{});
}

// A muted ringtone must never prevent Answer and Decline from appearing.
// One task owns each call. A stop arriving during a lookup invalidates it.
const pending=new Set<string>();
export async function backgroundRing(id:string,uid:string,hint:CallHint={}){
  if(currentAccount()!==uid || pending.has(id))return;
  const api:Alerts=require("expo-notifications");
  const live=()=>pending.has(id) && currentAccount()===uid;
  const eligible=()=>live() && AppState.currentState!=="active";
  const card=!!(hint.localCard||hint.nativeCard);
  pending.add(id);
  try {
    // The authenticated recipient and short push lifetime allow us to
    // present the incoming call immediately. Android can suspend fetch callbacks.
    const seconds=hint.localCard && hint.expiresAt
      ? Math.min(42,Math.ceil((hint.expiresAt-Date.now())/1000))
      : (await remaining(id)) ?? 0;
    if(!live() || !Number.isFinite(seconds) || seconds<1 || seconds>45)return;
    const deadline=Date.now()+seconds*1000;
    const display=card ? ensureCallCard(api,id,hint,live).catch(()=>{}) : Promise.resolve();
    try{
      const [allowed,standard,voice]=await Promise.all([
        api.getPermissionsAsync(),
        api.getNotificationChannelAsync("incoming-calls"),
        api.getNotificationChannelAsync("brelap-voice-v2"),
      ]);
      const muted=[standard,voice].some(c=>c && (c.importance<api.AndroidImportance.DEFAULT || c.sound===null));
      if(allowed.granted && backgroundRingAvailable && eligible() && !muted && !ringtone.current())
        ringtone.start(id,seconds,(voice??standard)?.enableVibrate??true);
    }catch{/* Keep the displayed controls if Android can't start audio. */}
    await display;
    while(live() && Date.now()<deadline){
      await wait(Math.min(2400,Math.max(0,deadline-Date.now())));
      if(!live() || await remaining(id)===0)break;
    }
  }finally{
    pending.delete(id);
    if(ringtone.current()===id && AppState.currentState!=="active")ringtone.finish(id);
    if(card)await api.dismissNotificationAsync(id).catch(()=>{});
  }
}
