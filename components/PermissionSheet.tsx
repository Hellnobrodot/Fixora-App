import React, { useEffect, useState } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { nativePush, registerPush } from "../data/push";

export function PermissionSheet({uid,calling}:{uid:string;calling:boolean}) {
  const [open,show] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [states,set] = useState<Record<string,string>>({});
  const api = nativePush();
  const options = [
    {title:"Notifications",icon:"notifications",detail:"Incoming calls, messages and orders",
      read:async()=> {
        const p=await api!.getPermissionsAsync();
        const channel=await api!.getNotificationChannelAsync("activity").catch(()=>null);
        return channel?.importance===api!.AndroidImportance.NONE ? {granted:false,canAskAgain:false}:p;
      },ask:()=>api!.requestPermissionsAsync()},
    {title:"Camera",icon:"camera",detail:"Video calls and listing photos",
      read:async()=> (await import("expo-camera")).Camera.getCameraPermissionsAsync(),
      ask:async()=> (await import("expo-camera")).Camera.requestCameraPermissionsAsync()},
    {title:"Microphone",icon:"mic",detail:"Calls and voice messages",
      read:async()=> (await import("expo-audio")).getRecordingPermissionsAsync(),
      ask:async()=> (await import("expo-audio")).requestRecordingPermissionsAsync()},
    {title:"Location",icon:"location",detail:"Nearby services while using Brelap",
      read:async()=> (await import("expo-location")).getForegroundPermissionsAsync(),
      ask:async()=> (await import("expo-location")).requestForegroundPermissionsAsync()}
  ] as const;
  useEffect(()=>{
    if(!api)return;
    let active=true,revision=0;
    async function refresh(first=false){
      const rev=++revision;
      const entries=await Promise.all(options.map(async o=>{
        const p=await o.read().catch(()=>null);
        return [o.title,!p?"":p.granted?"Allowed":p.canAskAgain?"Allow":"Settings"];
      }));
      if(!active||rev!==revision)return;
      set(Object.fromEntries(entries));
      if(first && entries.some(([,state])=>state==="Allow"||state==="Settings"))show(true);
    }
    const timer=setTimeout(()=>void refresh(true),1100);
    const listener=AppState.addEventListener("change",state=>{if(state==="active")void refresh()});
    return ()=>{active=false;clearTimeout(timer);listener.remove()};
  },[uid]);
  if(!open||calling)return null;
  return <Modal transparent animationType="slide" onRequestClose={()=>show(false)}>
    <View style={{flex:1,justifyContent:"flex-end",backgroundColor:"#07132b77"}}>
      <ScrollView style={{flexGrow:0,maxHeight:"90%",backgroundColor:"white",borderTopLeftRadius:30,borderTopRightRadius:30}}
        contentContainerStyle={{padding:24,paddingBottom:36,gap:16}}>
        <View style={{alignSelf:"center",width:40,height:4,borderRadius:2,backgroundColor:"#d3d8df"}}/>
        <Text style={{fontFamily:"JakartaBold",fontSize:25}}>Set up Brelap</Text>
        <Text style={{fontSize:15,color:"#515c70"}}>Choose what to allow. You can change these permissions in your phone settings.</Text>
        {options.map(o=>{
          const state=states[o.title];
          if(!state)return null;
          return <Pressable key={o.title} accessibilityRole="button" disabled={busy||state==="Allowed"}
            style={{flexDirection:"row",gap:12,alignItems:"center",paddingVertical:8}}
            onPress={async()=>{
              setBusy(true);setError("");
              try{
                if(state==="Settings")return await Linking.openSettings();
                const p=await o.ask();
                set(old=>({...old,[o.title]:p.granted?"Allowed":p.canAskAgain?"Allow":"Settings"}));
                if(p.granted&&o.title==="Notifications")await registerPush(uid);
              }catch{setError("Couldn’t finish setup. Check your connection and phone settings.")}
              finally{setBusy(false)}
            }}>
            <Ionicons name={o.icon} size={23} color="#182339"/>
            <View style={{flex:1,gap:4}}>
              <Text style={{fontFamily:"JakartaBold",fontSize:16}}>{o.title}</Text>
              <Text style={{color:"#566278"}}>{o.detail}</Text>
            </View>
            <Text style={{color:state==="Allowed"?"#08764c":"#155ccd",fontFamily:"JakartaBold"}}>{state}</Text>
          </Pressable>
        })}
        {!!error&&<Text accessibilityRole="alert">{error}</Text>}
        <Pressable accessibilityRole="button" onPress={()=>show(false)} style={{backgroundColor:"#176dea",padding:16,borderRadius:30}}>
          <Text style={{textAlign:"center",color:"white",fontFamily:"JakartaBold",fontSize:16}}>Continue</Text>
        </Pressable>
      </ScrollView>
    </View>
  </Modal>
}
