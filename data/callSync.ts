import {supabase} from "../supabase";
import type {CallRecord} from "./callTimeline";
export async function callDelta(peer:string|null,rows:CallRecord[],limit:number):Promise<CallRecord[]>{
  const local=new Map(rows.map(r=>[r.id,r]));
  const known=Object.fromEntries(rows.map(r=>[r.id,[r.state,r.answered_at??null,r.ended_at??null]]));
  const {data,error}=await supabase.rpc("brelap_call_delta",{peer,known,page_size:limit});
  if(error)throw error;
  return data.map((r:CallRecord)=>r.caller?r:local.get(r.id)).filter(Boolean);
}
