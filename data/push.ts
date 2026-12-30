import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo-modules-core";
import { NativeModules, Platform } from "react-native";
import { supabase } from "../supabase";
let token = "";
export function nativePush(): typeof import("expo-notifications") | null {
  if (
    Platform.OS !== "android" ||
    !(NativeModules.FixoraLiveEffects?.firebaseMessaging ?? Constants.expoConfig?.extra?.pushEnabled) ||
    !requireOptionalNativeModule("ExpoNotificationPermissionsModule")
  )
    return null;
  return require("expo-notifications");
}
export async function registerPush(uid: string, ask = false) {
  const api = nativePush();
  if (!api) return false;
  await api.setNotificationChannelAsync("incoming-calls", {
    name: "Incoming calls",
    importance: api.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 600, 250, 600],
  });
  await api.setNotificationChannelAsync("activity", {
    name: "Fixora activity",
    importance: api.AndroidImportance.HIGH,
  });
  await Promise.all([
    api.setNotificationCategoryAsync("fixoraChat", [
      { identifier: "fxReply", buttonTitle: "Reply", textInput: {placeholder:"Reply",submitButtonTitle:"Send"} },
      { identifier: "fxRead", buttonTitle: "Mark as read" },
      { identifier: "fxMute", buttonTitle: "Mute 1h" },
    ]),
    api.setNotificationCategoryAsync("fixoraCall", [
      { identifier: "fxDecline", buttonTitle: "Decline", options:{isDestructive:true} },
      { identifier: "fxAnswer", buttonTitle: "Answer" },
    ]),
  ]).catch(() => console.warn("Notification actions unavailable"));
  let { granted, status } = await api.getPermissionsAsync();
  if (!granted && (ask || status === "undetermined")) granted = (await api.requestPermissionsAsync()).granted;
  if (!granted) return false;
  const value = (
    await api.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
    })
  ).data;
  if ((await supabase.auth.getSession()).data.session?.user.id !== uid)
    return false;
  const { error } = await supabase.rpc("set_fixora_push", {
    device_token: value,
    enabled: true,
  });
  if (error) throw error;
  token = value;
  return true;
}
export async function unregisterPush() {
  if (token) {
    const { error } = await supabase.rpc("set_fixora_push", {
      device_token: token,
      enabled: false,
    });
    if (!error) token = "";
  }
}
