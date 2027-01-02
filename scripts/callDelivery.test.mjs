import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("native and legacy phones get distinct incoming and stop payloads", {skip:!process.env.FEED_PGLITE}, async()=>{
 const {PGlite}=await import(process.env.FEED_PGLITE);
 const db=new PGlite();
 try {
  await db.exec(`
    create schema auth; create schema private;
    create function auth.uid() returns uuid language sql as $$ select 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid $$;
    create table private.fixora_devices(token text primary key, owner_id uuid, refreshed_at timestamptz default now(), compact boolean, preview boolean, interactive boolean, visible_chat_fallback boolean, action_mask integer);
    create function public.set_fixora_push(text,boolean) returns void language sql as $$ insert into private.fixora_devices(token,owner_id) values ($1,auth.uid()) on conflict do nothing $$;
    create table public.user_settings(user_id uuid,message_notifications boolean);
    create function private.fixora_push_person(uuid) returns jsonb language sql as $$ select '{"title":"Caller"}'::jsonb $$;
    create table private.sent(batch jsonb);
    create function private.fixora_queue_push(jsonb) returns void language sql as $$ insert into private.sent values($1) $$;
    create table public.calls(id uuid default gen_random_uuid(), caller uuid default gen_random_uuid(), callee uuid default auth.uid(), video boolean, created_at timestamptz default now());
  `);
  await db.exec(readFileSync("supabase/migrations/20270109150000_native_incoming_calls.sql","utf8"));
  await db.exec(readFileSync("supabase/migrations/20270109160000_android_background_actions.sql","utf8"));
  await db.exec(`
    create trigger ring after insert or update on public.calls for each row execute function private.fixora_ring_alert();
    select public.brelap_register_actions('native',true,true,63);
    select public.brelap_register_actions('noTask',true,false,48);
    select public.brelap_register_actions('older',true,true,31);
    select public.brelap_register_actions('ios',false,false,7);
    insert into public.calls(video) values(true);
  `);
  async function sent(){
    return (await db.query("select jsonb_array_elements(batch) as msg from private.sent")).rows.map(r=>r.msg);
  }
  const list=await sent();
  assert.equal(list.length,6);
  for(const name of ["native","noTask"]){
    const messages=list.filter(row=>row.to===name&&!row.data.ringAudioId);
    assert.equal(messages.length,1);
    const [m]=messages;
    assert.ok(m.data.callId && m.data.nativeIncomingCall && m.data.video && m.data.expiresAt);
    assert.equal(m.priority,"high");
    assert.equal(m.data.sender,"Caller");
    assert.equal(m.title,undefined);
    assert.equal(m.body,undefined);
    assert.equal(m.sound,undefined);
  }
  const audio=list.find(m=>m.to==="native" && m.data.ringAudioEvent==="start");
  assert.equal(audio.data.ringAudioId,list.find(m=>m.to==="native"&&m.data.callId).data.callId);
  assert.equal(audio.data.nativeCard,true);
  assert.equal(audio.data.localPreview,true);
  assert.equal(audio.channelId,undefined);
  assert.equal(list.filter(m=>m.to==="older").length,2);
  assert.ok(list.find(m=>m.to==="ios").title);
  await db.exec("truncate private.sent;update public.calls set video=false");
  const stops=await sent();
  assert.equal(stops.filter(m=>m.data.endCall).length,3);
  assert.equal(stops.filter(m=>m.to==="native").length,2);
  assert.equal(stops.find(m=>m.to==="native"&&m.data.ringAudioId).data.ringAudioEvent,"stop");
  await db.exec("truncate private.sent;insert into public.user_settings values(auth.uid(),false);insert into public.calls(video) values(false)");
  assert.equal((await sent()).length,0);
  await db.exec(`
    truncate public.user_settings;
    alter table user_settings add column community_notifications boolean, add column commerce_notifications boolean, add column repair_updates boolean;
    create table private.brelap_comment_snooze(owner_id uuid,post_id uuid,until_at timestamptz);
    create table private.fixora_chat_snooze(owner_id uuid,conversation_id uuid,until_at timestamptz);
    create table profiles(id uuid,avatar_url text);
    create table test_notices(id uuid default gen_random_uuid(),recipient_id uuid default auth.uid(),actor_id uuid default gen_random_uuid(),type text,entity_type text,entity_id uuid default gen_random_uuid(),source_comment_id uuid,message text,item_image text);
    create trigger notify after insert on test_notices for each row execute function private.fixora_dispatch();
    insert into test_notices(type,entity_type,source_comment_id,message) values
      ('message','conversation',null,'private text'),('comment','post',gen_random_uuid(),'Hello'),('like','post',null,null);
  `);
  const notices=await sent();
  const android=notices.filter(m=>m.to==="native");
  assert.equal(android.length,3);
  for(const action of ["fixoraChat","brelapComment"]){
    const push=android.find(m=>m.data.actions===action);
    assert.deepEqual(Object.keys(push).sort(),["data","priority","to","ttl"]);
    assert.ok(push.data.sender && push.data.recipient && push.data.localPreview);
    assert.equal(push.data.commentPreview,action==="fixoraChat"?undefined:"Hello");
    assert.ok(!JSON.stringify(push).includes("private text"));
  }
  assert.equal(android.find(m=>m.data.actions==="brelapView").body,"Liked your post");
  assert.equal(notices.filter(m=>m.to==="ios"&&m.title&&m.body).length,3);
  assert.equal(notices.filter(m=>m.to==="noTask"&&m.title&&m.body).length,3);
  await db.exec(`
    truncate private.sent;
    insert into private.brelap_comment_snooze select recipient_id,entity_id,now()+interval '1 hour' from test_notices where type='comment';
    insert into test_notices select * from test_notices where type='comment';
  `);
  assert.equal((await sent()).length,0);
 } finally {await db.close()}
});
