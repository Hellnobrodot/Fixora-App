import {useEffect} from "react";
import {AppState,Platform} from "react-native";
import {nativePush,registerPush} from "../data/push";

// The OS owns each prompt. Never present two permission activities together.
let chain=Promise.resolve();
export function PermissionSheet({uid,calling}:{uid:string;calling:boolean}){
  useEffect(()=>{
    if(calling||Platform.OS==="web")return;
    let live=true;
    const api=nativePush();
    async function run(){
      const requests=[
        async()=>{
          if(!api)return;
          if(Platform.OS==="android")await api.setNotificationChannelAsync("activity",{name:"Brelap activity",sound:"default",importance:api.AndroidImportance.HIGH});
          let p=await api.getPermissionsAsync();
          if(live&&p.status==="undetermined"&&p.canAskAgain)p=await api.requestPermissionsAsync();
          if(live&&p.granted)void registerPush(uid).catch(()=>{});
        },
        async()=>{
          const {Camera}=await import("expo-camera");
          if((await Camera.getCameraPermissionsAsync()).status==="undetermined"&&live)await Camera.requestCameraPermissionsAsync();
        },
        async()=>{
          const audio=await import("expo-audio");
          if((await audio.getRecordingPermissionsAsync()).status==="undetermined"&&live)await audio.requestRecordingPermissionsAsync();
        },
        async()=>{
          const location=await import("expo-location");
          if((await location.getForegroundPermissionsAsync()).status==="undetermined"&&live)await location.requestForegroundPermissionsAsync();
        },
      ];
      for(const request of requests){
        while(live&&AppState.currentState!=="active")await new Promise(resolve=>setTimeout(resolve,250));
        if(!live)return;
        await request().catch(()=>{});
        await new Promise(resolve=>setTimeout(resolve,350));
      }
    }
    const timer=setTimeout(()=>{chain=chain.then(run,run)},900);
    return ()=>{live=false;clearTimeout(timer)};
  },[uid,calling]);
  return null;
}
