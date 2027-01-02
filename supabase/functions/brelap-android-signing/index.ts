import {createRemoteJWKSet,jwtVerify} from "npm:jose@6.1.3";
import {createClient} from "npm:@supabase/supabase-js@2";
const issuer="https://token.actions.githubusercontent.com";
const keys=createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));
const repo="Hellnobrodot/Fixora-App";
const ref="refs/heads/main";
const workflow=repo+"/.github/workflows/sign-android.yml@"+ref;
const audience="brelap-android-release-1512862071";
Deno.serve(async req=>{
  if(req.method!=="POST")return new Response(null,{status:405});
  const jwt=req.headers.get("x-brelap-identity")?.match(/^Bearer (\S+)$/)?.[1];
  if(!jwt)return new Response(null,{status:401});
  try{
    const {payload:p}=await jwtVerify(jwt,keys,{issuer,audience,algorithms:["RS256"],maxTokenAge:"90s",subject:"repo:Hellnobrodot@371323510/Fixora-App@1512862071:ref:"+ref});
    if(p.repository!==repo||p.repository_id!=="1512862071"||p.repository_owner_id!=="371323510"||
       p.actor_id!=="371323510"||p.ref!==ref||p.event_name!=="workflow_dispatch"||
       p.workflow_ref!==workflow||p.job_workflow_ref!==workflow||p.runner_environment!=="github-hosted"){
      return new Response(null,{status:403});
    }
  }catch(e:any){console.warn("OIDC verification failed",e.code||e.name,e.claim||"");return new Response(null,{status:401});}
  const candidate=await req.text();
  if(candidate.length>20000)return new Response(null,{status:400});
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const {data,error}=await db.rpc("brelap_android_key",{candidate});
  if(error||!data)return new Response(null,{status:503});
  return new Response(data,{headers:{"Cache-Control":"no-store","Content-Type":"application/json"}});
});
