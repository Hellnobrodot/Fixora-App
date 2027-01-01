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

// Keep the task alive while ringing. Recheck for hangups even if the stop push
// is dropped. Android also enforces the supplied timeout independently of JS.
export async function backgroundRing(id:string,uid:string) {
  const eligible=()=>backgroundRingAvailable && currentAccount()===uid &&
    AppState.currentState!=="active";
  if(!eligible() || ringtone.current())return;
  const api:typeof import("expo-notifications")=require("expo-notifications");
  const [allowed,standard,voice]=await Promise.all([
    api.getPermissionsAsync(),api.getNotificationChannelAsync("incoming-calls"),
    api.getNotificationChannelAsync("brelap-voice-v2"),
  ]);
  if(!allowed.granted || !standard || [standard,voice].some(c=>c &&
      (c.importance<api.AndroidImportance.DEFAULT || c.sound===null)))return;
  await ringtone.wake(id,async()=> (await remaining(id)) ?? 0,eligible,
    (voice ?? standard).enableVibrate);
  while (ringtone.current()===id && eligible()){
    await new Promise(resolve=>setTimeout(resolve,3000));
    if(ringtone.current()!==id || !eligible())break;
    if(await remaining(id)===0)ringtone.finish(id);
  }
}
