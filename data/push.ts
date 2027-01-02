import { backgroundRingAvailable } from "./callSound";
import { compact, enablePreviews } from "./pushPreview";
import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo-modules-core";
import { AppState, NativeModules, Platform } from "react-native";
import { supabase } from "../supabase";
import Storage from "@react-native-async-storage/async-storage";
const registrationKey = "fixora.notification.registration";
let generation = 0;
let token = "";
export function nativePush(): typeof import("expo-notifications") | null {
  if (Platform.OS==="ios" && requireOptionalNativeModule("ExpoNotificationPermissionsModule"))
    return require("expo-notifications");
  if (
    Platform.OS !== "android" ||
    !(NativeModules.FixoraLiveEffects?.firebaseMessaging ||
      Constants.expoConfig?.android?.package === "com.fixora.standalone" ||
      Constants.expoConfig?.extra?.pushEnabled) ||
    !requireOptionalNativeModule("ExpoNotificationPermissionsModule")
  )
    return null;
  return require("expo-notifications");
}
const registrations = new Map<string, Promise<boolean>>();
export function registerPush(uid: string) {
  const key = uid + ":" + generation;
  const current = registrations.get(key);
  if (current) return current;
  const work = timedRegistration(uid).finally(() =>
    registrations.delete(key),
  );
  registrations.set(key, work);
  return work;
}
async function timedRegistration(uid: string) {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      register(uid, () => expired),
      new Promise<boolean>((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(
            new Error("Notification registration timed out. Please retry."),
          );
        }, 30000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function register(uid: string, expired: () => boolean) {
  const start = generation;
  const api = nativePush();
  if (!api) return false;
  if (compact || Platform.OS==="ios")
    api.setNotificationHandler({
      handleNotification: async (n) => {
        const ring =
          !!n.request.content.data?.phoneTest ||
          AppState.currentState !== "active";
        return {
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: ring,
          shouldSetBadge: false,
        };
      },
    });
  if (Platform.OS==="android") {
  await api.setNotificationChannelAsync("incoming-calls", {
    name: "Incoming calls",
    importance: api.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 600, 250, 600],
  });
  await api.setNotificationChannelAsync("activity", {
    name: "Brelap activity",
    sound: "default",
    importance: api.AndroidImportance.HIGH,
  });
  }
  const categories: [string,import("expo-notifications").NotificationAction[]][] = [
    ["brelapView", [{identifier:"viewNotice",buttonTitle:"View",options:{opensAppToForeground:true}}]],
    ["brelapComment", [
      {identifier:"commentReply",buttonTitle:"Reply",
       textInput:{placeholder:"Reply to comment",submitButtonTitle:"Send"},
       options:{opensAppToForeground:true}},
      {identifier:"commentRead",buttonTitle:"Mark as read"},
      {identifier:"commentMute",buttonTitle:"Mute 1h"},
    ]],
    ["fixoraChat", [
      {
        identifier: "fxReply",
        buttonTitle: "Reply",
        textInput: { placeholder: "Reply", submitButtonTitle: "Send" },
      },
      { identifier: "fxRead", buttonTitle: "Mark as read" },
      { identifier: "fxMute", buttonTitle: "Mute 1h" },
    ]],
    ["fixoraCall", [
      {
        identifier: "fxDecline",
        buttonTitle: "Decline",
        options: { isDestructive: true },
      },
      { identifier: "fxAnswer", buttonTitle: "Answer" },
    ]],
  ];
  // Read back the persisted actions. A failed category must not disable the others.
  let viewReady=false;
  let mask=0;
  for(let attempt=0;attempt<2 && mask!==7;attempt++){
    for(const [name,actions] of categories){
      await api.setNotificationCategoryAsync(name,actions,{}).catch(()=>null);
    }
    const saved=await api.getNotificationCategoriesAsync().catch(()=>[]);
    mask=categories.reduce((bits,[name,expected])=>{
      const found=saved.find(c=>c.identifier===name);
      if(!expected.every(action=>found?.actions?.some(a=>a.identifier===action.identifier)))return bits;
      if(name==="brelapView"){viewReady=true;return bits;}
      return bits | (name==="fixoraChat"?1:name==="brelapComment"?2:4);
    },0);
  }
  if (!(await api.getPermissionsAsync()).granted) return false;
  // A muted activity channel must not unregister calls or prevent token rotation.
  const value = (
    await api.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
    })
  ).data;
  if ((await supabase.auth.getSession()).data.session?.user.id !== uid)
    return false;
  // Only advertise on-device previews after the native task is ready.
  const preview = await enablePreviews(api).catch(() => false);
  if (start !== generation) return false;
  const prior = token || (await Storage.getItem(registrationKey));
  if (start !== generation) return false;
  if (expired()) return false;
  const { error } = await supabase.rpc("brelap_register_actions", {
    action_mask:mask | (preview && NativeModules.FixoraLiveEffects?.nativeIncomingCall ? 128 : 0) | (preview && viewReady && NativeModules.FixoraLiveEffects?.nativeActions ? 64 : 0) | (NativeModules.FixoraLiveEffects?.nativeIncomingCall ? 32 : 0) | (NativeModules.FixoraLiveEffects?.nativeActions ? 16 : 0) | (preview && backgroundRingAvailable ? 8 : 0),
    device_token: value,
    compact,
    preview,
  });
  if (error) throw error;
  if (start !== generation) {
    await supabase.rpc("set_fixora_push", {
      device_token: value,
      enabled: false,
    });
    return false;
  }
  if(preview && NativeModules.FixoraLiveEffects?.nativeIncomingCall)
    void import("./previewKeys").then(m=>m.preparePreviews(uid)).catch(()=>{});
  token = value;
  await Storage.setItem(registrationKey, value);
  if (prior && prior !== value)
    await supabase.rpc("set_fixora_push", {
      device_token: prior,
      enabled: false,
    });
  return true;
}
export async function unregisterPush() {
  generation++;
  await import("./previewKeys").then(m=>m.forgetPreviews()).catch(()=>{});
  token ||= (await Storage.getItem(registrationKey)) || "";
  if (token) {
    const { error } = await supabase.rpc("set_fixora_push", {
      device_token: token,
      enabled: false,
    });
    if (!error) {
      token = "";
      await Storage.removeItem(registrationKey);
    }
  }
}
