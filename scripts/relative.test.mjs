import test from "node:test";
import assert from "node:assert/strict";
import { formatPostTimestamp as ago } from "../data/time.ts";
import { closest } from "../data/nearby.ts";
test("elapsed time changes to local date after seven days", () => {
  const d = new Date(2026, 11, 27, 12);
  for (const [seconds, expected] of [
    [-1, "Just now"],
    [30, "30 seconds ago"],
    [120, "2 min ago"],
    [86400, "1 day ago"],
    [604799, "6 days ago"],
    [604800, "27/12/2026"],
  ])
    assert.equal(ago(d.toISOString(), +d + seconds * 1000), expected);
});
test("local places sorted by distance, including across the date line", () => {
  assert.deepEqual(
    closest(
      [
        ["Far", "", 2, 179.9],
        ["B", "", 0, -179.9],
        ["A", "", 0, 179.91],
      ],
      0,
      179.9,
    ).map((x) => x[0]),
    ["A", "B"],
  );
});
