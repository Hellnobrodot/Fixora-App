import { test } from "node:test";
import assert from "node:assert/strict";
import { encodePeaks, decodePeaks, clock } from "../data/waveform.ts";
test("voice notes retain peak order across a long recording", () => {
  const peaks = Array(3600).fill(3);
  peaks[1102] = 26;
  const data = encodePeaks(peaks);
  assert.equal(data.length, 36);
  assert.equal(data[11], "f");
  assert.ok(decodePeaks(data)[11] > 25);
  assert.equal(clock(123.6), "2:03");
});
test("short or old recordings use a bounded waveform", () => {
  assert.equal(encodePeaks([26]), "f".repeat(36));
  assert.equal(encodePeaks([]), "");
  assert.deepEqual(decodePeaks("invalid"), Array(36).fill(4));
});
