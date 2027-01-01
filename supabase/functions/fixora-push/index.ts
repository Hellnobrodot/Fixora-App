// A random, short-lived, single-use job ID is the webhook credential.
// Callers cannot supply recipients, alert text or a destination URL.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
Deno.serve(async req => {
  if (req.method !== "POST") return new Response(null,{status:405});
  const input = await req.json().catch(()=>null);
  if (typeof input?.job !== "string" || !/^[0-9a-f-]{36}$/.test(input.job)) return new Response(null,{status:400});
  const {data,error} = await db.rpc("fixora_claim_push",{job:input.job});
  if(error || !data) return new Response(null,{status:error?500:404});
  const access = data.access || Deno.env.get("FIXORA_EXPO_PUSH_TOKEN") || Deno.env.get("EXPO_ACCESS_TOKEN") || Deno.env.get("EXPO_TOKEN");
  if(!access) return new Response("missing_expo_access",{status:503});
  const headers = {Authorization:"Bearer "+access,"Content-Type":"application/json"};
  const post = async (path:string,body:unknown) => {
    const res=await fetch("https://exp.host/--/api/v2/push/"+path,{
      method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(8000),redirect:"error"
    });
    if(!res.ok) throw Error("expo_http_"+res.status);
    return (await res.json()).data;
  };
  const describe = (item:any) => item?.status==="ok" ? "ok" :
    ["DeviceNotRegistered","InvalidCredentials","MismatchSenderId","MessageTooBig","MessageRateExceeded"].includes(item?.details?.error) ? item.details.error : "failed";
  try {
    const results:string[]=[];
    for(let i=0;i<data.batch.length;i+=100){
      const batch=data.batch.slice(i,i+100);
      const sentAt=new Date().toISOString();
      const tickets=await post("send",batch);
      async function retire(tokens:string[]){
        if(!tokens.length)return;
        const {error}=await db.rpc("retire_invalid_push_tokens",{invalid_tokens:tokens,sent_before:sentAt});
        if(error)console.warn("Push registration cleanup failed");
      }
      await retire(batch.filter((_:unknown,j:number)=>describe(tickets[j])==="DeviceNotRegistered").map((item:any)=>item.to));
      results.push(...tickets.map(describe));
      const ids=tickets.filter((t:any)=>t.status==="ok").map((t:any)=>t.id);
      if(ids.length) EdgeRuntime.waitUntil((async()=>{
        await new Promise(done=>setTimeout(done,12000));
        const receipts=await post("getReceipts",{ids});
        await retire(batch.filter((_:unknown,j:number)=>describe(receipts[tickets[j]?.id])==="DeviceNotRegistered").map((item:any)=>item.to));
        console.log("Push receipts",ids.map((id:string)=>receipts[id]?describe(receipts[id]):"pending"));
      })().catch(()=>console.warn("Push receipt unavailable")));
    }
    return Response.json({tickets:results});
  } catch(e) {
    return new Response(e instanceof Error && /^expo_http_\d+$/.test(e.message)?e.message:"delivery_error",{status:502});
  }
});
