import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {randomBytes,randomUUID} from "node:crypto";
import ts from "typescript";

function load(path,mocks,globals={}){
  const source=readFileSync(new URL("../"+path, import.meta.url),"utf8");
  const js=ts.transpileModule(source,{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS
  }}).outputText;
  const out={},require=createRequire(import.meta.url);
  new Function("exports","require",...Object.keys(globals),js)(
    out,id=>mocks[id]??require(id),...Object.values(globals));
  return out;
}
test("Native session migration survives restart, detects corrupt storage and serializes logout",async()=>{
  const disk=new Map([["token","old-session"]]),vault=new Map();
  const open=()=>load("data/sessionStorage.ts",{
    "react-native":{Platform:{OS:"android"}},
    "expo-crypto":{getRandomBytes:randomBytes},
    "expo-secure-store":{getItemAsync:async k=>vault.get(k),setItemAsync:async(k,v)=>vault.set(k,v)},
    "@react-native-async-storage/async-storage":{default:{
      getItem:async k=>disk.get(k),setItem:async(k,v)=>disk.set(k,v),removeItem:async k=>disk.delete(k)
    }}
  }).sessionStorage;
  assert.equal(await open().getItem("token"),"old-session");
  assert(!disk.get("token").includes("old-session"));
  const storage=open();
  assert.equal(await storage.getItem("token"),"old-session");
  disk.set("token",disk.get("token").slice(0,-6)+"AAAAAA");
  assert.equal(await storage.getItem("token"),null);
  await Promise.all([storage.setItem("token","fresh"),storage.removeItem("token")]);
  assert(!disk.has("token"));
});
test("Paystack handler only posts matched successful verifications to settlement",async()=>{
  const ref="FX-"+randomUUID(), settlements=[];
  let handler,provider;
  const admin={auth:{getUser:async()=>({data:{user:{id:"buyer",email:"buyer@example.invalid"}}})},
    rpc:async(_,args)=>{
      if(args.op==="settle") settlements.push(args);
      return {data:{paid:false}};
    }};
  load("supabase/functions/fixora-paystack/index.ts",{
    "npm:@supabase/supabase-js@2":{createClient:()=>admin}
  },{
    Deno:{env:{get:()=> "sk_test_fixture"},serve:h=>handler=h},
    fetch:async()=>Response.json({status:true,data:provider})
  });
  async function verify(change){
    provider={reference:ref,domain:"test",currency:"GHS",amount:1200,status:"success",...change};
    return handler(new Request("https://example.invalid",{method:"POST",headers:{authorization:"Bearer fixture"},
      body:JSON.stringify({action:"verify",ref})}));
  }
  for(const mismatch of [{reference:"different"},{domain:"live"},{currency:"USD"},{amount:1.5}]){
    assert.equal((await verify(mismatch)).status,409);
  }
  assert.equal((await (await verify({status:"pending"})).json()).paid,false);
  assert.equal(settlements.length,0);
  assert.equal((await (await verify({})).json()).paid,true);
  assert.deepEqual(settlements,[{op:"settle",account:"buyer",testing:true,reference_id:ref,amount_minor:1200}]);
});
