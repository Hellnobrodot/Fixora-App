import { compact } from "./pushPreview";
import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo-modules-core";
import { AppState, NativeModules, Platform } from "react-native";
import { supabase } from "../supabase";
import Storage from "@react-native-async-storage/async-storage";
const registrationKey = "fixora.notification.registration";
let generation = 0;
let token = "";
export function nativePush(): typeof import("expo-notifications") | null {
  if (
    Platform.OS !== "android" ||
    !(
      NativeModules.FixoraLiveEffects?.firebaseMessaging ??
      (Constants.expoConfig?.android?.package === "com.fixora.standalone" ||
        Constants.expoConfig?.extra?.pushEnabled)
    ) ||
    !requireOptionalNativeModule("ExpoNotificationPermissionsModule")
  )
    return null;
  return require("expo-notifications");
}
const registrations=new Map<string,Promise<boolean>>();
export function registerPush(uid: string, ask = false) {
  const key=uid+":"+generation;
  const current=registrations.get(key);
  if(current)return current;
  const work=timedRegistration(uid,ask).finally(()=>registrations.delete(key));
  registrations.set(key,work);
  return work;
}
async function timedRegistration(uid:string,ask:boolean) {
  let expired=false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      register(uid, ask,()=>expired),
      new Promise<boolean>((_, reject) => {
        timer = setTimeout(() => {
          expired=true;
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
async function register(uid: string, ask: boolean, expired:()=>boolean) {
  const start = generation;
  const api = nativePush();
  if (!api) return false;
  if (compact)
    api.setNotificationHandler({
      handleNotification: async (n) => {
        const ring =
          !!n.request.content.data?.phoneTest ||
          AppState.currentState !== "active" ||
          !!n.request.content.data?.callId;
        return {
          shouldShowBanner: ring,
          shouldShowList: ring,
          shouldPlaySound: ring,
          shouldSetBadge: false,
        };
      },
    });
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
  await Promise.all([
    api.setNotificationCategoryAsync("fixoraChat", [
      {
        identifier: "fxReply",
        buttonTitle: "Reply",
        textInput: { placeholder: "Reply", submitButtonTitle: "Send" },
      },
      { identifier: "fxRead", buttonTitle: "Mark as read" },
      { identifier: "fxMute", buttonTitle: "Mute 1h" },
    ]),
    api.setNotificationCategoryAsync("fixoraCall", [
      {
        identifier: "fxDecline",
        buttonTitle: "Decline",
        options: { isDestructive: true },
      },
      { identifier: "fxAnswer", buttonTitle: "Answer" },
    ]),
  ]).catch(() => console.warn("Notification actions unavailable"));
  let { granted, status } = await api.getPermissionsAsync();
  if (!granted && (ask || status === "undetermined"))
    granted = (await api.requestPermissionsAsync()).granted;
  if (!granted) {
    await unregisterPush();
    return false;
  }
  const channel = await api.getNotificationChannelAsync("activity");
  if (channel?.importance === api.AndroidImportance.NONE) return false;
  const value = (
    await api.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
    })
  ).data;
  if ((await supabase.auth.getSession()).data.session?.user.id !== uid)
    return false;
  // Deliver a generic alert via Android even when the JS process is stopped.
  const preview = false;
  if (start !== generation) return false;
  const prior = token || (await Storage.getItem(registrationKey));
  if (start !== generation) return false;
  if(expired())return false;
  const { error } = await supabase.rpc("fixora_register_phone", {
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
  token = value;
  await Storage.setItem(registrationKey, value);
  if (prior && prior !== value)
    await supabase.rpc("set_fixora_push", {
      device_token: prior,
      enabled: false,
    });
  return true;
}
export async function testPhoneAlert(uid: string) {
  if (!(await registerPush(uid, true))) return "settings";
  const { data, error } = await supabase.rpc("test_phone_alert", {
    device_token: token,
  });
  if (error) throw error;
  return data ? "sent" : "wait";
}
export async function unregisterPush() {
  generation++;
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
