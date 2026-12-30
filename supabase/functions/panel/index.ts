import {createClient} from "npm:@supabase/supabase-js@2";
import {Secret,TOTP} from "npm:otpauth@9.4.1";

const origin="https://brelap-operations.minimarigold1024.chatgpt.site";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store"};
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
function respond(data:unknown,status=200){return Response.json(data,{status,headers})}
async function gate(op:string,p:Record<string,unknown>){
 const {data,error}=await db.rpc("panel_gate",{op,p});
 if(error)throw error;
 return data;
}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return respond(null,403);
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST"||!req.headers.get("content-type")?.startsWith("application/json"))return respond(null,405);
 const denied=()=>respond({error:"Check your credentials, authenticator code or access. Wait before retrying."},401);
 try{
  const raw=await req.text();
  if(raw.length>8192)return respond(null,413);
  const {op,input}=JSON.parse(raw);
  if(op==="prepare"||op==="login"){
   const email=String(input.email||"").trim().toLowerCase();
   const invite=String(input.invite||"").trim();
   if(!email.includes("@")||email.length>254)return denied();
   if(op==="prepare"){
    if(!invite)return denied();
    const secret=new Secret({size:20});
    if(!await gate("prepare",{email,invite,secret:secret.base32}))return denied();
    return respond({uri:new TOTP({issuer:"Brelap Admin",label:email,secret}).toString()});
   }
   const password=input.password;
   if(typeof password!=="string"||new TextEncoder().encode(password).length>72||!/^\d{6}$/.test(input.code))return denied();
   const proof=await gate("password",{email,invite,password});
   if(!proof?.secret)return denied();
   const now=Date.now();
   const delta=new TOTP({secret:Secret.fromBase32(proof.secret)}).validate({token:String(input.code),timestamp:now,window:1});
   if(delta===null)return denied();
   const token=await gate("finish",{email,invite,password,factor:proof.factor,step:Math.floor(now/30000)+delta});
   return token?respond({token}):denied();
  }
  // Never relay arbitrary RPC operations or the internal factor checks.
  if(!["operations","staff_action","logout","document"].includes(op)||typeof input.token!=="string"||!/^[a-f0-9]{64}$/.test(input.token))return denied();
  const result=await gate(op,input);
  if(result==null)return denied();
  if(op==="document"){
   const {data,error}=await db.storage.from("verification-documents").download(input.path);
   if(error||!data||!["image/png","image/jpeg","image/webp"].includes(data.type))return respond(null,404);
   return new Response(data,{headers:{...headers,"Content-Type":data.type,"X-Content-Type-Options":"nosniff"}});
  }
  return respond(result);
 }catch(e){
  const msg=e instanceof Object&&"message" in e?String(e.message):"";
  const allowed=["Access denied","Invalid staff invitation","Active verified store receipt required","Identity evidence required","Owner cannot be reassigned","Unknown staff","Missing report"];
  return respond({error:allowed.includes(msg)?msg:"Could not complete the request."},400);
 }
});
