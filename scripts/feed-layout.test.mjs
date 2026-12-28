import test from "node:test";
import assert from "node:assert/strict";
import { mediaRatio, pageHeight } from "../components/mediaSize.ts";
import { readFileSync, readdirSync } from "node:fs";
test("Feed fills available width and preserves source proportions", () => {
  for (const [w, h] of [
    [1080, 1080],
    [1080, 1920],
    [1080, 1350],
    [1920, 1080],
  ]) {
    for (const display of [320, 390, 430, 768])
      assert.ok(
        Math.abs(
          pageHeight(display, mediaRatio(w, h), false) - (display * h) / w,
        ) < 0.001,
      );
  }
  assert.equal(mediaRatio(0, 0), null);
  assert.equal(pageHeight(360, undefined, true), 640);
});
test("Distinct animated empty states ship with their sources", () => {
  const files = readdirSync("assets/scenes").filter((f) => f.endsWith(".webp"));
  assert.ok(files.length >= 18);
  assert.equal(
    new Set(
      files.map((f) => readFileSync("assets/scenes/" + f).toString("base64")),
    ).size,
    files.length,
  );
  for (const file of files) {
    const lottie = JSON.parse(
      readFileSync("design/lottie/" + file.replace("webp", "json")),
    );
    assert.ok(lottie.layers.some((l) => l.ks.p.a === 1));
  }
});
