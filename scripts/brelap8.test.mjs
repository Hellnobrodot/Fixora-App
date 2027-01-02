import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {activePlan} from '../supabase/functions/brelap-store/plan.ts';

function moduleFor(name,stubs){
  const source=readFileSync(new URL('../data/'+name+'.ts',import.meta.url),'utf8');
  const exports={};
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function("exports","require",js)(exports,id=>stubs[id]);
  return exports;
}
test('DM story source uses the profile cache without a feed round trip; remote misses coalesce',async()=>{
  const row={id:"story",author_id:"owner",expires_at:new Date(Date.now()+60000).toISOString(),caption:"Hello"};
  let called=0, uid="me";
  const stories=moduleFor("replyStory",{
    "./device":{currentAccount:()=>uid,onAccount:()=>{}},
    "./fixoraRepository":{storedStories:owner=>owner?[row]:[],listStories:async()=>{called++;return [{...row,id:"remote"}]}}
  });
  const ref={id:row.id,caption:""};
  assert.equal((await stories.resolveStory("owner",ref,"")).id,row.id);
  assert.equal(called,0);
  assert.equal(stories.matchStory([row],"other",ref,""),undefined);
  assert.equal(stories.matchStory([{...row,expires_at:"2000-01-01"}],"owner",ref,""),undefined);
  assert.equal(stories.matchStory([row,row],"owner",{id:"",caption:"Hello"},new Date().toISOString()),undefined);
  const next={...ref,id:"remote"};
  const both=await Promise.all([stories.resolveStory("owner",next,""),stories.resolveStory("owner",next,"")]);
  assert.equal(both[1].id,"remote");assert.equal(called,1);
  const result=stories.resolveStory("owner",next,"");uid="changed";
  assert.equal(await result,undefined);
});
test('call sync preserves cached records, updates call state, drops removed calls',async()=>{
 const old={id:"old",caller:"a",state:"accepted"};
 const change={id:"updated",caller:"a",state:"ended"};
 const {callDelta}=moduleFor("callSync",{"../supabase":{supabase:{rpc:async(name,args)=>{
   assert.equal(name,"brelap_call_delta");
   assert.deepEqual(args.known.old,["accepted",null,null]);
   return {data:[change,{id:"old"}]};
 }}}});
 const result=await callDelta(null,[old,{id:"gone"}],80);
 assert.equal(result[1],old);assert.deepEqual(result,[change,old]);
});
test('subscription benefits exclude sandbox, expired and refunded purchases',()=>{
 const entry={expires_date:'2030-01-01',product_identifier:'prod'};
 const purchase={is_sandbox:false,store:'play_store'};
 const check=()=>activePlan({entitlements:{brelap_plus:entry},subscriptions:{prod:purchase}},Date.parse('2027-01-02')).plan;
 assert.equal(check(),'Plus');
 purchase.is_sandbox=true;assert.equal(check(),null);
 purchase.is_sandbox=false;purchase.refunded_at='2027-01-01';assert.equal(check(),null);
 delete purchase.refunded_at;entry.expires_date='2027-01-01';assert.equal(check(),null);
});
