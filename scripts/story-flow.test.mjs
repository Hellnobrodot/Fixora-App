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
