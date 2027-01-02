// The push provider only handles authenticated ciphertext. Keep a bounded set
// of recently used conversation keys in the device's protected storage.
import * as SecureStore from "expo-secure-store";
import {secretbox} from "tweetnacl";
import {Buffer} from "buffer";
import {supabase} from "../supabase";
import {currentAccount} from "./device";

type Keys=Record<string,string>;
const slot=(uid:string)=>"brelap.dm."+uid;
let generation=0;
let warmed="";
async function load(uid:string):Promise<Keys>{
  const raw=await SecureStore.getItemAsync(slot(uid));
  return raw ? JSON.parse(raw) : {};
}

export async function preparePreviews(uid:string){
  if(!uid || currentAccount()!==uid || warmed===uid)return;
  const version=generation;
  const {data,error}=await supabase.from("conversations").select("id")
    .eq("is_group",false).order("last_message_at",{ascending:false,nullsFirst:false}).limit(8);
  if(error||!data||currentAccount()!==uid||generation!==version)return;
  const previous=await load(uid);
  const keys:Keys={};
  for(const {id} of data){
    if(currentAccount()!==uid||generation!==version)return;
    if(previous[id]){keys[id]=previous[id];continue;}
    const {data:value,error:failure}=await supabase.rpc("fixora_chat_key",{thread:id});
    if(!failure&&typeof value==="string"&&Buffer.from(value,"base64").length===32)
      keys[id]=value;
  }
  if(currentAccount()!==uid||generation!==version)return;
  await SecureStore.setItemAsync(slot(uid),JSON.stringify(keys),{
    keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
  if(generation!==version || currentAccount()!==uid)await SecureStore.deleteItemAsync(slot(uid));
  else if(Object.keys(keys).length===data.length)warmed=uid;
}

export async function forgetPreviews(){
  generation++;
  warmed="";
  const uid=currentAccount();
  if(uid)await SecureStore.deleteItemAsync(slot(uid));
}

export async function readPreview(uid:string,packet:any){
  if(!uid || uid!==currentAccount() || !packet || typeof packet.box!=="string" ||
    !packet.box.startsWith("fx1:") || packet.box.length>2000)return;
  const encoded=(await load(uid))[packet.thread];
  if(!encoded || uid!==currentAccount())return;
  const raw=Buffer.from(packet.box.slice(4),"base64");
  const clear=secretbox.open(raw.subarray(24),raw.subarray(0,24),Buffer.from(encoded,"base64"));
  if(!clear)return;
  const m=JSON.parse(Buffer.from(clear).toString());
  if(m.thread===packet.thread && m.sender===packet.sender && typeof m.body==="string")return m.body;
}
