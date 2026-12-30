import {useEffect,useState} from "react";
import Svg,{Path,Defs,LinearGradient,Stop} from "react-native-svg";
import {supabase} from "../supabase";

const requests=new Map<string,Promise<string|null>>();
function tier(id:string){
 if(!requests.has(id)){
  requests.set(id,Promise.resolve(supabase.rpc("brelap_badge",{who:id})).then(r=>r.data??null).catch(()=>null));
  setTimeout(()=>requests.delete(id),60000);
 }
 return requests.get(id)!;
}
export function TrustBadge({id}:{id?:string|null}){
 const [badge,set]=useState<{id:string,value:string|null}>();
 useEffect(()=>{let live=true;if(id)tier(id).then(value=>{if(live)set({id,value})});return()=>{live=false}},[id]);
 if(!badge||badge.id!==id||!badge.value)return null;
 const gold=badge.value==="gold";
 return <Svg width={19} height={19} viewBox="0 0 24 24" accessible accessibilityLabel={gold?"Identity verified":"Paid verification"}>
 <Defs><LinearGradient id="metal" x2="1" y2="1"><Stop stopColor="#9B6108"/><Stop offset=".5" stopColor="#FFE486"/><Stop offset="1" stopColor="#C08616"/></LinearGradient></Defs>
 <Path fill={gold?"url(#metal)":"#1478ef"} d="M9 2Q12 -1 15 2Q20 1 20 6Q25 8 22 12Q25 16 20 18Q20 23 15 22Q12 25 9 22Q4 23 4 18Q-1 16 2 12Q-1 8 4 6Q4 1 9 2"/>
 <Path d="M7 12l3.2 3.2L17 8.6" stroke={gold?"#201809":"white"} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
 </Svg>
}
