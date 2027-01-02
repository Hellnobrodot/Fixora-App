import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
function boot(name, disk, extras = {}, fetch) {
  const source = readFileSync(
    new URL("../data/" + name + ".ts", import.meta.url),
    "utf8",
  );
  const js = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const result = {},
    callbacks = [];
  let uid = "";
  const device = {
    currentAccount: () => uid,
    onAccount: (fn) => callbacks.push(fn),
    read: (k) => structuredClone(disk.get(uid + k)),
    save: (k, v) => !!disk.set(uid + k, structuredClone(v)),
  };
  const mocks = { "./device": device, ...extras };
  new Function("exports", "require", "fetch", js)(
    result,
    (id) => mocks[id] ?? require(id),
    fetch,
  );
  result.switchTo = (id) => {
    uid = id;
    callbacks.forEach((fn) => fn());
  };
  result.switchTo("alice");
  return result;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
test("offline queries restore only matching reads and respect access errors", async () => {
  const disk = new Map(),
    url = "https://app.test/rest/v1/products?select=*";
  const headers = {
    authorization:
      "Bearer x." +
      Buffer.from('{"sub":"alice"}').toString("base64url") +
      ".test",
  };
  let status = 200;
  const api = async () => {
    if (!status) throw Error("offline");
    return new Response("[1]", { status });
  };
  const start = () => boot("offlineReads", disk, {}, api);
  let d = start();
  await d.offlineFetch(url, { headers });
  await wait(130);
  status = 0;
  d = start();
  assert.deepEqual(await (await d.offlineFetch(url, { headers })).json(), [1]);
  await assert.rejects(d.offlineFetch(url, { headers, method: "POST" }));
  await assert.rejects(d.offlineFetch(url + "a", { headers }));
  d.switchTo("bob");
  await assert.rejects(d.offlineFetch(url, { headers }));
  d.switchTo("alice");
  status = 403;
  assert.equal((await d.offlineFetch(url, { headers })).status, 403);
  status = 0;
  await assert.rejects(d.offlineFetch(url, { headers }));
});
test("queued chat survives restart, retries lost acknowledgement once and keeps order", async () => {
  const disk = new Map(),
    threads = new Map(),
    server = new Map();
  let state = "offline";
  const supabase = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: "alice" } } },
      }),
    },
    from: () => {
      let row, id;
      return {
        insert(r) {
          row = r;
          return this;
        },
        select() {
          return this;
        },
        eq(k, v) {
          if (k === "id") id = v;
          return this;
        },
        single() {
          if (state === "offline") throw Error("offline");
          if (state === "blocked") return { error: { code: "42501" } };
          if (id) return { data: server.get(id) };
          if (server.has(row.id)) return { error: { code: "23505" } };
          server.set(row.id, row);
          if (state === "lost") throw Error("lost");
          return { data: row };
        },
      };
    },
  };
  const start = () =>
    boot("outbox", disk, {
      "expo-crypto": { randomUUID },
      "./chat": { threads, encodeBody: async (t, u, b) => "encoded:" + b },
      "../supabase": { supabase },
      "./chatSound": { sentSound() {} },
    });
  let d = start();
  d.enqueue("alice", "chat", "one");
  d.enqueue("alice", "chat", "two");
  await wait(5);
  assert.equal(d.queued("alice").length, 2);
  assert.equal(threads.size, 0);
  d = start();
  d.switchTo("bob");
  await d.flush();
  assert.equal(server.size, 0);
  d.switchTo("alice");
  state = "lost";
  await d.flush();
  assert.equal(server.size, 1);
  state = "online";
  d = start();
  await Promise.all([d.flush(), d.flush()]);
  assert.equal(d.queued("alice").length, 0);
  assert.deepEqual(
    [...server.values()].map((r) => r.body),
    ["encoded:one", "encoded:two"],
  );
  assert.deepEqual(
    threads.get("alicechat").map((r) => r.body),
    ["one", "two"],
  );
  state = "blocked";
  d.enqueue("alice", "chat", "three");
  await wait(5);
  assert.equal(d.queued("alice")[0].failed, true);
  assert.equal(server.size, 2);
});
test("group outbox reuses the request ID on restart and stops on permission changes", async () => {
  const disk = new Map(),
    attempts = [];
  let mode = "lost";
  const supabase = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: "alice" } } },
      }),
    },
    rpc: async (name, args) => {
      attempts.push({ name, ...args });
      if (mode === "lost") throw Error("offline");
      if (mode === "changed") return { error: { code: "P0001" } };
      return { data: true };
    },
  };
  const start = () =>
    boot("outbox", disk, {
      "expo-crypto": { randomUUID },
      "./chat": { encodeGroupBody: async () => "encrypted" },
      "../supabase": { supabase },
      "./chatSound": {},
    });
  let d = start();
  d.enqueue("alice", "room", "one", 4);
  await wait(15);
  assert.equal(d.queued("alice").length, 1);
  mode = "online";
  d = start();
  await d.flush();
  assert.equal(d.queued("alice").length, 0);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal(attempts[0].name, "brelap_group_send");
  assert.equal(attempts[0].key_version, 4);
  mode = "changed";
  d.enqueue("alice", "room", "two", 4);
  await wait(10);
  assert.equal(d.queued("alice")[0].failed, true);
  await d.flush();
  assert.equal(attempts.length, 3);
});

test("offline hearts survive a restart, coalesce and sync only for the right account", async () => {
  const disk = new Map(),
    writes = [];
  let online = false,
    account = "alice";
  const supabase = {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: account } } },
      }),
    },
    from: () => ({
      async insert(payload) {
        if (!online) throw Error("offline");
        writes.push(payload);
        return { error: null };
      },
      delete() {
        return {
          eq(k, v) {
            assert.equal(k, "member");
            assert.equal(v, "alice");
            return {
              async eq(k, v) {
                writes.push(["remove", k, v]);
                return { error: null };
              },
            };
          },
        };
      },
    }),
  };
  const start = () => boot("watchSync", disk, { "../supabase": { supabase } });
  const change = {
    field: "product",
    id: "phone",
    wanted: true,
    row: { product: "phone", service: null, p: { name: "Phone" }, o: null },
  };
  let q = start();
  assert(q.stageWatch("alice", change));
  await q.flushWatches("alice", () => assert.fail("offline write"));
  q = start();
  assert.equal(q.overlayWatches([])[0].p.name, "Phone");
  q.switchTo("bob");
  assert.deepEqual(q.overlayWatches([]), []);
  q.switchTo("alice");
  online = true;
  account = "bob";
  await q.flushWatches("alice", () => assert.fail("wrong account"));
  assert.equal(q.watchChanges().length, 1);
  account = "alice";
  await q.flushWatches("alice", (_, ok) => assert(ok));
  assert.deepEqual(writes, [{ product: "phone" }]);
  assert.equal(start().watchChanges().length, 0);
  q.stageWatch("alice", change);
  q.stageWatch("alice", { ...change, wanted: false });
  assert.deepEqual(q.overlayWatches([change.row]), []);
  await q.flushWatches("alice", (_, ok) => assert(ok));
  assert.deepEqual(writes[1], ["remove", "product", "phone"]);
});

test("screens restore after late sign-in and ignore stale background and other account writes", () => {
  const disk = new Map();
  let uid, listener;
  class StoredMap extends Map {
    constructor() {
      super();
    }
    get(key) {
      return super.get(key) ?? disk.get(key);
    }
    set(key, value) {
      disk.set(key, value);
      return super.set(key, value);
    }
  }
  const cache = boot("screenCache", disk, {
    "./device": { StoredMap, currentAccount: () => uid, onAccount: () => {} },
    "./AuthContext": {
      useAuth: () => ({ session: uid ? { user: { id: uid } } : null }),
    },
    react: {
      useCallback: (fn) => fn,
      useSyncExternalStore: (subscribe, get) => {
        subscribe(() => listener?.());
        return get();
      },
    },
  });
  const screen = () => cache.useCachedRows("Orders");
  assert.equal(screen()[2], false);
  disk.set("alice:Orders", [{ id: 1 }]);
  uid = "alice";
  const [rows, save, cached] = screen();
  assert(cached);
  assert.equal(rows[0].id, 1);
  save((old) => [...old, { id: 2 }]);
  cache.warmRows(uid, "Orders", []);
  assert.equal(screen()[0].length, 2);
  uid = "bob";
  assert.equal(screen()[2], false);
  save([]);
  assert.equal(disk.get("alice:Orders").length, 2);
  let notified = false;
  listener = () => {
    notified = true;
  };
  cache.warmRows("bob", "Orders", [{ id: 3 }]);
  assert(notified);
  assert.equal(screen()[0][0].id, 3);
});

test("profile store hydrates when imported after sign-in and keeps data on failed refresh", async () => {
  const disk = new Map([
    [
      "aliceownRow",
      { id: "alice", avatar_url: "saved.jpg", full_name: "Example" },
    ],
    ["alicemy-posts", [{ id: 1 }]],
  ]);
  const store = boot("profileStore", disk, {
    "./device": {
      currentAccount: () => "alice",
      onAccount: () => {},
      read: (k) => disk.get("alice" + k),
      save: () => {},
    },
    "./postDeletion": { onPostDeleted: () => {} },
    "../supabase": { supabase: { auth: { onAuthStateChange: () => {} } } },
    "./fixoraRepository": {
      onOwnProfile: () => {},
      listMyPosts: async () => {
        throw Error("offline");
      },
      getCurrentProfile: async () => {
        throw Error("offline");
      },
    },
  });
  assert.equal(store.getProfile().avatarUrl, "saved.jpg");
  await assert.rejects(store.loadProfileFromSupabase());
  assert.equal(store.getProfile().avatarUrl, "saved.jpg");
  assert.equal(store.getProfilePosts()[0].id, 1);
});

test("products survive secondary lookup errors, restart and failed refresh without crossing accounts", async () => {
  const disk = new Map();
  let online = true;
  const batch = [];
  const supabase = {
    rpc: () => ({ abortSignal: async () => ({ data: {} }) }),
    from(table) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order: async () =>
          online
            ? {
                data: Array.from({ length: 68 }, (_, i) => ({
                  id: i,
                  seller_id: String(i),
                })),
              }
            : { error: { message: "offline" } },
        in: async (k, ids) => {
          if (table === "shop_profiles") throw Error("unavailable");
          batch.push(ids.length);
          return { data: ids.map((id) => ({ id })) };
        },
      };
    },
  };
  const start = () =>
    boot("fixoraRepository", disk, {
      "./alerts": {},
      "./chat": {},
      "./chatSound": {},
      "./batchActivity": { batchActivity: () => () => {} },
      "../supabase": { supabase, requireSupabaseConfig() {} },
    });
  const rows = await start().listProducts();
  assert.deepEqual(batch, [60, 8]);
  assert.equal(rows.length, 68);
  assert.equal(rows[67].seller_profile.id, "67");
  online = false;
  const second = start();
  await assert.rejects(second.listProducts(), /offline/);
  assert.deepEqual(second.productCache, rows);
  second.switchTo("bob");
  assert.deepEqual(second.productCache, []);
});

test("encrypted snapshots and pinned covers reopen offline and are purged on account change", async () => {
  const files = new Map(),
    downloads = [];
  class File {
    constructor(parent, name) {
      this.uri = (parent.uri || parent) + "/" + name;
      this.name = name;
    }
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.length || 0;
    }
    bytesSync() {
      return files.get(this.uri);
    }
    write(bytes) {
      files.set(this.uri, bytes);
    }
    delete() {
      files.delete(this.uri);
    }
    move(dest) {
      dest.write(this.bytesSync());
      this.delete();
      this.uri = dest.uri;
    }
    static async downloadFileAsync(url, file) {
      downloads.push(url);
      file.write(new Uint8Array([1]));
    }
  }
  class Directory extends File {
    create() {
      this.write([]);
    }
    list() {
      return [...files.keys()]
        .filter((k) => k.startsWith(this.uri + "/"))
        .map((k) => new File(this, k.split("/").pop()));
    }
    delete() {
      this.list().forEach((f) => f.delete());
      super.delete();
    }
  }
  const start = () => {
    const api = boot("device", files, {
      "./sessionStorage": { protectedKey: () => new Uint8Array(32) },
      "react-native": { Platform: { OS: "android" } },
      "expo-file-system": {
        File,
        Directory,
        Paths: { document: "doc", cache: "tmp" },
      },
      "expo-crypto": {
        getRandomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
      },
    });
    api.activate("alice");
    return api;
  };
  const url =
    "https://app.test/storage/v1/object/public/product-media/item.jpg";
  let api = start();
  assert.ok(api.save("products", [{ id: "item" }]));
  await api.pinCovers(
    "alice",
    [
      url,
      url,
      url + "?token=private",
      url.replace("product-media", "chat-media"),
    ],
    () => true,
  );
  assert.deepEqual(downloads, [url]);
  api = start();
  assert.deepEqual(api.read("products"), [{ id: "item" }]);
  assert.ok(api.offlineCopy(url));
  api.activate("bob");
  assert.equal(api.read("products"), undefined);
  assert.equal(api.offlineCopy(url), undefined);
  assert.equal(files.size, 0);
});

test("a failed local save requires a confirmed encrypted send", async () => {
  const disk = new Map();
  disk.set = () => false;
  let online = true;
  const d = boot("outbox",disk,{
    "expo-crypto":{randomUUID},
    "./chat":{encodeBody:async ()=>"sealed"},
    "./chatSound":{sentSound:()=>{}},
    "../supabase":{supabase:{
      auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})},
      from:()=>({insert:row=>({select:()=>({single:async()=>{
        assert.equal(row.body,"sealed");
        if(!online)throw Error("offline");
        return {data:row};
      }})})})
    }}
  });
  const sent=[];
  d.listenQueue(row=>sent.push(row));
  await d.enqueue("alice","chat","hi");
  assert.equal(sent[0].body,"hi");
  online=false;
  await assert.rejects(d.enqueue("alice","chat","again"),/confirm delivery/);
  assert.equal(sent.length,1);
});

test("direct and group send clear native text immediately and preserve a later draft", async()=>{
  const {composerDraft}=boot("composerDraft",new Map());
  let value="", cleared=0, finish;
  const c=composerDraft(text=>value=text,()=>cleared++);
  c.edit("I missed your call");
  const response=c.submit(body=>{
    assert.equal(body,"I missed your call");
    return new Promise(resolve=>finish=resolve);
  });
  assert.equal(cleared,1);
  assert.equal(value,"");
  c.edit("Next message");
  assert.equal(await c.submit(()=>assert.fail("double send")),false);
  finish(true);
  assert.equal(await response,true);
  assert.equal(value,"Next message");
  await c.submit(async()=>false);
  assert.equal(value,"Next message");
  await c.submit(async()=>{c.edit("changed");return false});
  assert.equal(value,"changed");
  await c.submit(async()=>true);
  assert.equal(value,"");
});

test("local snapshot failure still sends likes and removes an unconfirmed offline change",async()=>{
  let online=true;
  const disk=new Map(), writes=[];
  disk.set=()=>false;
  const supabase={
    auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})},
    from:()=>({insert:async row=>{
      if(!online)throw Error("offline");
      writes.push(row);
      return {error:null};
    }})
  };
  const d=boot("watchSync",disk,{"../supabase":{supabase}});
  const change={field:"product",id:"watch",row:{product:"watch"},wanted:true};
  assert.equal(d.stageWatch("alice",change),true);
  await d.flushWatches("alice",(_,ok)=>assert.ok(ok));
  assert.deepEqual(writes,[{product:"watch"}]);
  online=false;
  d.stageWatch("alice",change);
  let failed=false;
  await d.flushWatches("alice",(_,ok,offline)=>{failed=!ok&&offline});
  assert.ok(failed);
  assert.deepEqual(d.watchChanges(),[]);
  assert.equal(d.stageWatch("bob",change),false);
});

test("Android requests POST_NOTIFICATIONS once even when Expo initially says denied",async()=>{
  for(const version of [31,33,35]){
    let allowed=version<33, count=0;
    const api={
      AndroidImportance:{HIGH:4},setNotificationChannelAsync:async()=>{},
      getPermissionsAsync:async()=>({granted:allowed,status:allowed?"granted":"denied"}),
    };
    const d=boot("notificationAccess",new Map(),{"react-native":{
      Platform:{OS:"android",Version:version},
      PermissionsAndroid:{
        PERMISSIONS:{POST_NOTIFICATIONS:"post"},RESULTS:{GRANTED:"granted"},
        check:async()=>allowed,request:async key=>{
          assert.equal(key,"post");count++;allowed=true;return "granted";
        }
      }
    }});
    assert.deepEqual(await Promise.all([d.requestNotificationAccess(api),d.requestNotificationAccess(api)]),[true,true]);
    assert.equal(count,version>=33?1:0);
  }
});

test("background message saves once for offline open, ignores stale messages and account changes",()=>{
  const disk=new Map();
  const inbox=new Map([["alice",[{id:"thread",unread_count:0}]]]),threads=new Map();
  const d=boot("incomingChat",disk,{"./chat":{threads,inbox},"./alerts":{messagePreview:s=>s}});
  const row={id:"new",conversation_id:"thread",body:"sealed",created_at:"2027-01-01T09:00:00Z"};
  d.cacheIncoming("alice",row,"hello","notice");
  d.cacheIncoming("alice",row,"hello","notice");
  d.cacheIncoming("alice",{...row,id:"old",created_at:"2027-01-01T08:00:00Z"},"previous");
  assert.deepEqual(threads.get("alicethread").map(r=>r.body),["previous","hello"]);
  assert.equal(inbox.get("alice")[0].last_message.body,"hello");
  assert.equal(inbox.get("alice")[0].unread_count,1);
  assert.deepEqual(disk.get("alicechat-alert-routes"),[["notice","thread"]]);
  d.switchTo("bob");
  d.cacheIncoming("alice",{...row,id:"next"},"wrong account","other");
  assert.equal(threads.get("alicethread").length,2);
  assert.equal(disk.has("bobchat-alert-routes"),false);
});

test("profile requests run concurrently and skip unvisited service and class tabs",async()=>{
  const id="22222222-2222-4222-8222-222222222222";
  const batch=[];
  let release;
  const gate=new Promise(resolve=>release=resolve);
  const supabase={
    auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})},
    from(table){
      const result=async()=>{
        batch.push(table);
        await gate;
        return {data:table==="profiles"?{id}:table==="follows"?{follower_id:"alice"}:[],count:3};
      };
      return {select(){return this},eq(){return this},order(){return this},
        then(resolve,reject){return result().then(resolve,reject)},limit:result,maybeSingle:result};
    }
  };
  const repo=boot("fixoraRepository",new Map(),{
    "./alerts":{},"./chat":{},"./chatSound":{},"./batchActivity":{batchActivity:()=>()=>{}},
    "../supabase":{supabase,requireSupabaseConfig(){}}
  });
  const profile=repo.getPublicProfile(id);
  await wait(0);
  assert.deepEqual(batch.sort(),["follows","follows","follows","posts_feed","profiles"]);
  release();
  const result=await profile;
  assert.equal(result.isFollowing,true);
  assert.equal(result.followers,3);
  assert.equal(result.profile.id,id);
});

test("APK9 registers native calls even if the optional preview task fails and activity is muted",async()=>{
  const calls=[],categories=new Map();
  let allowed=true;
  const api={
    setNotificationHandler(){},AndroidImportance:{MAX:5,HIGH:4,NONE:0},
    setNotificationChannelAsync:async()=>{},getNotificationChannelAsync:async()=>({importance:0}),
    setNotificationCategoryAsync:async(identifier,actions)=>categories.set(identifier,{identifier,actions}),
    getNotificationCategoriesAsync:async()=>[...categories.values()],
    getPermissionsAsync:async()=>({granted:allowed}),getExpoPushTokenAsync:async()=>({data:"test-token"})
  };
  const d=boot("push",new Map(),{
    "./callSound":{backgroundRingAvailable:true},"./pushPreview":{compact:true,enablePreviews:async()=>{throw Error()}},
    "expo-constants":{default:{expoConfig:{android:{package:"com.fixora.standalone"}}}},
    "expo-modules-core":{requireOptionalNativeModule:()=>true},
    "react-native":{Platform:{OS:"android"},NativeModules:{FixoraLiveEffects:{nativeIncomingCall:true,nativeActions:true}}},
    "expo-notifications":api,"@react-native-async-storage/async-storage":{default:{getItem:async()=>null,setItem:async()=>{}}},
    "../supabase":{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})},
      rpc:async(name,params)=>{calls.push([name,params]);return {}}}}
  });
  assert.equal(await d.registerPush("bob"),false);
  assert.deepEqual(await Promise.all([d.registerPush("alice"),d.registerPush("alice")]),[true,true]);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],"brelap_register_actions");
  assert.equal(calls[0][1].action_mask,55);
  assert.equal(calls[0][1].preview,false);
  allowed=false;
  assert.equal(await d.registerPush("alice"),false);
  assert.equal(calls.length,1);
});

test("background tasks produce readable chat and comment alerts with correct Android categories",async()=>{
  const shown=[],ring=[];
  const id="12345678-1234-1234-1234-123456789012";
  let task,preview=true,attempt=0;
  const d=boot("pushPreview",new Map(),{
    "./callSound":{backgroundRing:async(id,user)=>ring.push(["start",id,user]),stopBackgroundRing:async id=>ring.push(["stop",id])},
    "react-native":{Platform:{OS:"android"},NativeModules:{FixoraLiveEffects:{pushStyle:2}}},
    "./localPreferences":{preferences:()=>({preview})},
    "./alerts":{messagePreview:s=>s},
    "./chat":{decodeBody:async()=>"Hello from the shop"},
    "./incomingChat":{cacheIncoming(){throw Error("storage unavailable")}},
    "expo-task-manager":{defineTask:(_,fn)=>{task=fn}},
    "expo-notifications":{AndroidNotificationPriority:{HIGH:"high"},scheduleNotificationAsync:async input=>shown.push(input)},
    "../supabase":{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})},
      rpc(name){assert.equal(name,"brelap_preview_message");return {abortSignal:async()=>++attempt===1?
        {error:"timeout"}:{data:{id:"message",conversation_id:"thread",body:"sealed"}}}}}}
  });
  const receive=(props,key="dataString")=>task({data:{data:{[key]:JSON.stringify({recipient:"alice",sender:"Sender",localPreview:true,...props})}}});
  await receive({notificationId:"dm"});
  assert.equal(shown[0].content.body,"Hello from the shop");
  assert.equal(shown[0].content.categoryIdentifier,"fixoraChat");
  await receive({notificationId:"comment",commentPreview:"Thank you"},"body");
  assert.equal(shown[1].content.body,"Thank you");
  assert.equal(shown[1].content.categoryIdentifier,"brelapComment");
  assert.equal(shown[1].content.data.actions,"brelapComment");
  preview=false;
  await receive({notificationId:"dm2",sender:"  "});
  assert.equal(shown[2].content.body,"New message");
  assert.equal(shown[2].content.title,"Brelap");
  await receive({notificationId:"dm3",recipient:"bob"});
  await receive({ringAudioId:id,ringAudioEvent:"start"});
  await receive({ringAudioId:id,ringAudioEvent:"stop"});
  assert.deepEqual(ring,[["start",id,"alice"],["stop",id]]);
  assert.equal(shown.length,3);
  for(const kind of ["Shop order","Offer","Post like"]){
    await receive({viewId:kind,viewText:kind+" test",actions:"brelapView"});
    assert.equal(shown.at(-1).content.body,kind+" test");
    assert.equal(shown.at(-1).content.categoryIdentifier,"brelapView");
    assert.equal(shown.at(-1).content.data.notificationId,kind);
  }
});

test("background ring restores missing controls once and releases ringtone on hang-up",async()=>{
  const id="12345678-1234-1234-1234-123456789012";
  const restored=[],events=[];
  const api={AndroidImportance:{DEFAULT:5},AndroidNotificationPriority:{MAX:"max"},
    getPermissionsAsync:async()=>({granted:true}),
    getNotificationChannelAsync:async()=>({importance:7,sound:"default",enableVibrate:true}),
    getPresentedNotificationsAsync:async()=>[],
    scheduleNotificationAsync:async input=>restored.push(input),
    dismissNotificationAsync:async()=>{}};
  const s=boot("callSound",new Map(),{
    "react-native":{Platform:{OS:"android"},AppState:{currentState:"background"},NativeModules:{InCallManager:{startRingtoneWithVibration(){}}}},
    "./ringSession":await import("../data/ringSession.ts"),
    "react-native-incall-manager":{default:{startRingtone:(tone)=>events.push(tone),stopRingtone:()=>events.push("stop")}},
    "expo-notifications":api,
    "../supabase":{supabase:{rpc:()=>({abortSignal:async()=>({data:35})})}}
  });
  const run=s.backgroundRing(id,"alice",{sender:"Caller",nativeCard:true});
  await wait(780);
  await s.stopBackgroundRing(id);
  await run;
  assert.equal(restored.length,1);
  assert.equal(restored[0].identifier,id);
  assert.equal(restored[0].content.categoryIdentifier,"fixoraCall");
  assert.equal(restored[0].content.data.callId,undefined);
  const {tapData}=await import("../data/notificationTap.ts");
  assert.equal(tapData({notification:{request:restored[0]}}).callId,id);
  assert.deepEqual(events,["_DEFAULT_","stop"]);
  api.getPresentedNotificationsAsync=async()=>[{request:{identifier:id,content:{title:"Caller"}}}];
  const existing=s.backgroundRing(id,"alice",{sender:"Caller",nativeCard:true});
  await wait(780);
  await s.stopBackgroundRing(id);
  await existing;
  assert.equal(restored.length,1);
  api.getNotificationChannelAsync=async()=>({importance:7,sound:null});
  const muted=s.backgroundRing(id,"alice",{sender:"Caller",localCard:true,expiresAt:Date.now()+35000});
  await wait(100);
  assert.equal(restored.length,2);
  assert.equal(restored[1].content.categoryIdentifier,"fixoraCall");
  await s.stopBackgroundRing(id);
  await muted;
  assert.deepEqual(events,["_DEFAULT_","stop","_DEFAULT_","stop"]);
});

test("a protected chat preview can be read with no background network access",async()=>{
  const nacl=require("tweetnacl"),key=nacl.randomBytes(32),nonce=nacl.randomBytes(24);
  const encoded=Buffer.from(key).toString("base64");
  const clear=Buffer.from(JSON.stringify({thread:"demo",sender:"sender",body:"The green headphones are ready."}));
  const box="fx1:"+Buffer.concat([nonce,nacl.secretbox(clear,nonce,key)]).toString("base64");
  const vault=new Map();
  const mocks={
    "expo-secure-store":{getItemAsync:async k=>vault.get(k),setItemAsync:async(k,v)=>vault.set(k,v),deleteItemAsync:async k=>vault.delete(k)},
    "../supabase":{supabase:{from(){return {select(){return this},eq(){return this},order(){return this},limit:async()=>({data:[{id:"demo"}]})}},rpc:async()=>({data:encoded})}}
  };
  await boot("previewKeys",new Map(),mocks).preparePreviews("alice");
  const phone=boot("previewKeys",new Map(),{...mocks,"../supabase":{}});
  const packet={thread:"demo",sender:"sender",box};
  assert.equal(await phone.readPreview("alice",packet),"The green headphones are ready.");
  assert.equal(await phone.readPreview("bob",packet),undefined);
  assert.equal(await phone.readPreview("alice",{...packet,sender:"other"}),undefined);
  assert.equal(await phone.readPreview("alice",{...packet,box:"plaintext"}),undefined);
  let task;
  const notices=[];
  boot("pushPreview",new Map(),{
    "./callSound":{},"./previewKeys":phone,"./alerts":{messagePreview:t=>t},
    "./localPreferences":{preferences:()=>({preview:true})},
    "react-native":{Platform:{OS:"android"},NativeModules:{FixoraLiveEffects:{pushStyle:2}}},
    "expo-task-manager":{defineTask:(_,fn)=>{task=fn}},
    "expo-notifications":{AndroidNotificationPriority:{HIGH:"high"},scheduleNotificationAsync:async n=>notices.push(n)},
    "../supabase":{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:"alice"}}}})}}}
  });
  await task({data:{data:{dataString:JSON.stringify({
    localPreview:true,recipient:"alice",sender:"Sender",previewId:"alert",actions:"fixoraChat",packet
  })}}});
  assert.equal(notices.length,1);
  assert.equal(notices[0].content.body,"The green headphones are ready.");
  assert.equal(notices[0].content.categoryIdentifier,"fixoraChat");
  assert.equal(notices[0].content.data.notificationId,"alert");
  await phone.forgetPreviews();
  assert.equal(await phone.readPreview("alice",packet),undefined);
});
