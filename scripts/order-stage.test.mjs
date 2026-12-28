import { test } from "node:test";
import assert from "node:assert/strict";
import { orderStage, orderGroup } from "../data/orderStage.ts";
test("split orders stay open until every package arrives", () => {
  const boxes = [{ status: "delivered" }, { status: "transit" }];
  assert.equal(orderStage("shipped", boxes), "transit");
  boxes[1].status = "arrived";
  assert.equal(orderStage("shipped", boxes), "arrived");
  assert.equal(orderGroup(orderStage("shipped", boxes)), "In progress");
  boxes[1].status = "delivered";
  assert.equal(orderGroup(orderStage("shipped", boxes)), "Delivered");
});
test("closed orders override stale rider statuses", () => {
  assert.equal(
    orderGroup(orderStage("refunded", [{ status: "transit" }])),
    "Closed",
  );
  assert.equal(orderStage("pending", []), "placed");
  assert.equal(orderStage("shipped", []), "transit");
});
