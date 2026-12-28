import test from "node:test";
import assert from "node:assert/strict";
import { canReact, storyGesture } from "../components/storyFlow.ts";
test("only signed-in visitors can like or reply to stories", () => {
  assert.equal(canReact("a", "a"), false);
  assert.equal(canReact(undefined, "a"), false);
  assert.equal(canReact("b", "a"), true);
});
test("holding anywhere resumes without advancing on release", () => {
  for (const x of [0.05, 0.5, 0.92])
    assert.equal(storyGesture(800, 0, 0, x), "resume");
  assert.equal(storyGesture(70, 0, 0, 0.1), "previous");
  assert.equal(storyGesture(70, 0, 0, 0.9), "next");
  assert.equal(storyGesture(110, -98, 12, 0.5), "next");
  assert.equal(storyGesture(190, 12, 145, 0.5), "close");
});
import { authorIndex } from "../components/storyFlow.ts";
import { persist } from "../components/writes.ts";
test("swipes skip the current author’s remaining frames", () => {
  const items = ["a", "a", "b", "b", "c"].map((author_id) => ({ author_id }));
  assert.equal(authorIndex(items, 0, 1), 2);
  assert.equal(authorIndex(items, 3, -1), 0);
  assert.equal(authorIndex(items, 4, 1), 5);
});
test("rapid reactions persist in tap order even after a failure", async () => {
  const events = [];
  await Promise.allSettled([
    persist("x", async () => {
      await new Promise((r) => setTimeout(r, 10));
      events.push(1);
      throw Error();
    }),
    persist("x", async () => events.push(2)),
  ]);
  assert.deepEqual(events, [1, 2]);
});
