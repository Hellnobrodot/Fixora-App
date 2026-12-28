import test from "node:test";
import assert from "node:assert/strict";
import { storyMedia } from "../data/storyMedia.ts";
import { tile, offset } from "../components/geography.ts";
test("story metadata matches picker output after conversion", () => {
  assert.equal(
    storyMedia("image", { uri: "file:///a.jpg", mimeType: "image/heic" })
      .extension,
    "jpg",
  );
  assert.equal(
    storyMedia("video", { uri: "file:///a.MP4", fileSize: 15 * 1024 ** 2 })
      .extension,
    "mp4",
  );
  assert.throws(() =>
    storyMedia("video", { uri: "x.mp4", fileSize: 15 * 1024 ** 2 + 1 }),
  );
  assert.throws(() =>
    storyMedia("image", { uri: "x.gif", mimeType: "image/gif" }),
  );
});
test("street map drag round-trips in Ghana at multiple zoom levels", () => {
  for (const z of [6, 15, 19]) {
    const p = { latitude: 5.56, longitude: -0.187 },
      a = tile(p, z),
      b = tile(offset(p, 0.25, -0.5, z), z);
    assert.ok(
      Math.abs(b.x - a.x - 0.25) < 1e-7 && Math.abs(b.y - a.y + 0.5) < 1e-7,
    );
  }
});
