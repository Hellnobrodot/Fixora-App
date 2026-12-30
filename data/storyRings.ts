import {useSyncExternalStore} from "react";
import {read,save,onAccount} from "./device";

const key="watched-story-ids";
const listeners=new Set<()=>void>();
const restore=()=>new Map(read<[string,number][]>(key)??[]);
let seen=restore();
function notify(){listeners.forEach(fn=>fn())}
onAccount(()=>{seen=restore();notify()});

export function rememberStory(id:string){
  if(seen.has(id))return;
  const now=Date.now();
  seen=new Map([...seen].filter(([,until])=>until>now));
  seen.set(id,now+86400000);
  save(key,[...seen]);
  notify();
}
function subscribe(fn:()=>void){
  listeners.add(fn);
  return ()=>{listeners.delete(fn)};
}
const snapshot=()=>seen;
export function useStoryRings(){
  const ids=useSyncExternalStore(subscribe,snapshot);
  return (s:{id:string;watched?:boolean})=>s.watched||ids.has(s.id);
}
