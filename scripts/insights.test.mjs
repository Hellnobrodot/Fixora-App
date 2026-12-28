import { test } from "node:test";
import assert from "node:assert/strict";
import { percent, timeline } from "../components/insightMath.ts";
test("audience values handle no views, mixed and all followers", () => {
  assert.equal(percent(0, 0), 0);
  assert.equal(percent(1, 3), 33);
  assert.equal(percent(4, 4), 100);
});
test("view history sums days in UTC, including a single day and gaps", () => {
  const series = timeline(
    [
      ["2026-12-01", 2],
      ["2026-12-04", 1],
    ],
    "2026-12-01T12:00:00Z",
    Date.parse("2026-12-07"),
  );
  assert.deepEqual(
    series.map((p) => p.x),
    [0, 0, 0.5, 1],
  );
  assert.deepEqual(
    series.map((p) => p.value),
    [0, 2, 3, 3],
  );
  assert.equal(
    timeline([["2026-12-01", 1]], "2026-12-01", Date.parse("2026-12-01")).at(-1)
      .value,
    1,
  );
});
