// Opaque UUID capability scoped to one sent email. Never accept a destination URL.
Deno.serve(async req=>{
 const u=new URL(req.url),ticket=u.searchParams.get("ticket"),action=u.searchParams.get("action")
 const headers={"cache-control":"no-store","referrer-policy":"no-referrer"}
 const bad=()=>new Response("This email link is unavailable.",{status:404,headers})
 if(!ticket||!(/^[0-9a-f-]{36}$/.test(ticket))||!["open","settings","unsubscribe"].includes(action||""))return bad()
 if(action==="unsubscribe"&&req.method==="GET"){
 // GETs from mail scanners must not change consent.
 return Response.redirect(u.origin+u.pathname+"?ticket="+ticket+"&action=settings",302)
 }
 if((action==="unsubscribe"?"POST":"GET")!==req.method)return bad()
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
 const response=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/brelap_email_link",{method:"POST",headers:{apikey:key,authorization:"Bearer "+key,"content-type":"application/json"},body:JSON.stringify({ticket,action})})
 if(!response.ok)return bad()
 const dest=await response.json()
 if(!dest)return bad()
 if(dest==="unsubscribed")return new Response("Unsubscribed from Brelap newsletters.",{headers})
 if(!/^\/[a-zA-Z0-9/?=_&-]+$/.test(dest)||dest.startsWith("//"))return bad()
 return new Response(null,{status:302,headers:{...headers,Location:"fixora-standalone://"+(dest==="/profile/controls"?"/profile/controls?page=Login%20devices%20%2F%20active%20sessions":dest)}})
})
