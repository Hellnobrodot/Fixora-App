import {createClient} from "npm:@supabase/supabase-js@2";
import {activePlan} from "./plan.ts";
Deno.serve(async req=>{
  if(req.method!=="POST")return new Response(null,{status:405});
  const token=Deno.env.get("REVENUECAT_WEBHOOK_TOKEN");
  const api=Deno.env.get("REVENUECAT_SERVER_KEY");
  if(!token||!api)return new Response(null,{status:503});
  if(req.headers.get("authorization")!=="Bearer "+token)return new Response(null,{status:401});
  const event=(await req.json().catch(()=>null))?.event;
  if(!event?.id)return new Response(null,{status:400});
  if(event.type==="TEST"||event.environment==="SANDBOX")return new Response(null,{status:204});
  const accounts=new Set<string>([event.app_user_id,
    ...[event.transferred_from,event.transferred_to].flatMap(a=>Array.isArray(a)?a:[])
    ].filter(v=>typeof v==="string"&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)));
  if(accounts.size>10)return new Response(null,{status:400});
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  for(const account of accounts){
    const res=await fetch("https://api.revenuecat.com/v1/subscribers/"+account,{
      headers:{Authorization:"Bearer "+api},signal:AbortSignal.timeout(6000),redirect:"error"
    });
    if(!res.ok)return new Response(null,{status:502});
    const {subscriber,request_date_ms}=await res.json();
    if(!subscriber?.entitlements||!subscriber?.subscriptions||!Number.isFinite(request_date_ms))return new Response(null,{status:502});
    const {error}=await db.rpc("brelap_sync_store",{account,...activePlan(subscriber,request_date_ms),observed_at:new Date(request_date_ms).toISOString()});
    if(error)return new Response(null,{status:500});
  }
  return new Response(null,{status:204});
});
