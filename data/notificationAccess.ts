import {PermissionsAndroid, Platform} from "react-native";

type Api = typeof import("expo-notifications");
let prompt: Promise<boolean> | undefined;

// Android can report "denied" before POST_NOTIFICATIONS has ever been requested.
// Older phones have only an app switch and per-channel controls in Settings.
export function requestNotificationAccess(api: Api) {
  if (!prompt) prompt=ask(api).finally(()=>{prompt=undefined});
  return prompt;
}
async function ask(api: Api) {
  if (Platform.OS==="android") {
    await api.setNotificationChannelAsync("activity",{
      name:"Brelap activity",sound:"default",importance:api.AndroidImportance.HIGH
    }).catch(()=>null);
    if (Number(Platform.Version)>=33) {
      const permission=PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
      if (!await PermissionsAndroid.check(permission)) {
        const result=await PermissionsAndroid.request(permission);
        if(result!==PermissionsAndroid.RESULTS.GRANTED)return false;
      }
    }
  }
  const status=await api.getPermissionsAsync();
  if (Platform.OS==="ios" && !status.granted && status.canAskAgain)
    return (await api.requestPermissionsAsync()).granted;
  return status.granted;
}
