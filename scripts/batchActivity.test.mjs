import { test } from "node:test";
import assert from "node:assert/strict";
import { batchActivity } from "../data/batchActivity.ts";
test("batch post activity by ID and handle missing or shuffled results", async () => {
  const calls = [];
  const read = batchActivity(async (ids) => {
    calls.push(ids);
    return ids
      .filter((id) => id !== "gone")
      .reverse()
      .map((post_id) => ({ post_id, saved: post_id === "a" }));
  });
  const [a, b, c, deleted] = await Promise.all([
    read("a"),
    read("b"),
    read("a"),
    read("gone").catch((e) => e),
  ]);
  assert.equal(a.saved, true);
  assert.equal(b.saved, false);
  assert.equal(a, c);
  assert.deepEqual(calls, [["a", "b", "gone"]]);
  assert.match(deleted.message, /unavailable/);
  await read("a");
  assert.equal(calls.length, 2);
});
test("failed batches recover and a full timeline respects RPC limits", async () => {
  let first = true;
  const read = batchActivity(async (ids) => {
    if (first) {
      first = false;
      throw Error("offline");
    }
    assert.ok(ids.length <= 100);
    return ids.map((post_id) => ({ post_id }));
  });
  await assert.rejects(read("a"), /offline/);
  const ids = Array.from({ length: 205 }, (_, i) => String(i));
  assert.deepEqual(
    (await Promise.all(ids.map(read))).map((r) => r.post_id),
    ids,
  );
});
