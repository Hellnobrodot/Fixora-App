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
