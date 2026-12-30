import test from "node:test";
import assert from "node:assert/strict";
import {
  describeCall,
  timeline,
  dayLabel,
  badgeLabel,
} from "../data/callTimeline.ts";
const call = {
  id: "c",
  created_at: new Date(10000).toISOString(),
  caller: "a",
  callee: "b",
  state: "ringing",
  video: true,
};
test("missed call renders differently for each participant after timeout", () => {
  assert.equal(describeCall(call, "b", 54999).detail, "Ringing…");
  assert.equal(describeCall(call, "a", 55000).detail, "No answer");
  assert.equal(describeCall(call, "b", 55000).detail, "Missed call");
  assert.equal(
    describeCall({ ...call, state: "declined" }, "a").detail,
    "Declined",
  );
});
test("completed voice and video calls use actual answer and end times", () => {
  for (const video of [true, false]) {
    const row = { ...call, state: "ended", video };
    assert.equal(describeCall(row, "a").detail, "Answered");
    for (const user of ["a", "b"])
      assert.equal(
        describeCall(
          {
            ...row,
            answered_at: new Date(25000).toISOString(),
            ended_at: new Date(91000).toISOString(),
          },
          user,
        ).detail,
        "1 min 6 sec",
      );
  }
});
test("calls merge with messages without mutating cached rows", () => {
  const m = [
    { created_at: new Date(20000).toISOString() },
    { created_at: new Date(0).toISOString() },
  ];
  assert.deepEqual(timeline(m, [call]), [
    m[1],
    { call, created_at: call.created_at },
    m[0],
  ]);
  assert.equal(m.length, 2);
});
test("local date boundaries and red badge counts", () => {
  const now = new Date(2027, 0, 1, 0, 2);
  assert.equal(dayLabel(now.toISOString(), now), "Today");
  assert.equal(
    dayLabel(new Date(2026, 11, 31, 23, 58).toISOString(), now),
    "Yesterday",
  );
  assert.deepEqual([0, 1, 2, 99, 100, 400].map(badgeLabel), [
    "",
    "1",
    "2",
    "99",
    "99+",
    "99+",
  ]);
});
test("requests stay at sent time between chat messages and calls", () => {
  const at = (n) => new Date(n).toISOString();
  const repairs = [
    { id: "late", created_at: at(12000) },
    { id: "first", created_at: at(5000), updated_at: at(25000) },
  ];
  const items = timeline(
    [
      { id: "latest", created_at: at(15000) },
      { id: "middle", created_at: at(7500) },
    ],
    [call],
    repairs,
  );
  assert.deepEqual(
    items.map((e) => e.repair?.id ?? e.call?.id ?? e.id),
    ["first", "middle", "c", "late", "latest"],
  );
});
