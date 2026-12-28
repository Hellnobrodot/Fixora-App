import assert from "node:assert/strict";
import test from "node:test";
import { matchesBrand, canManageShop } from "../components/shopFilters.ts";
import { target, showAlert } from "../data/alerts.ts";
test("seller entry requires both active approval and an existing named shop", () => {
  const shop = { id: "1", shop_name: "Fix" },
    approved = [{ application_type: "vendor", status: "approved" }];
  assert.equal(canManageShop(null, approved), false);
  assert.equal(
    canManageShop(shop, [{ application_type: "repairer", status: "approved" }]),
    false,
  );
  assert.equal(canManageShop(shop, []), false);
  assert.equal(canManageShop(shop, approved), true);
});
test("a product with no brand only enters matching filters", () => {
  const phone = { name: "Apple iPhone 14" };
  assert.ok(matchesBrand(phone, "Apple"));
  assert.ok(!matchesBrand(phone, "Samsung"));
  assert.ok(!matchesBrand(phone, "Other Brands"));
  assert.ok(matchesBrand({ name: "Q", brand: "Tecno" }, "Other Brands"));
  assert.ok(matchesBrand({ name: "Camera" }, "All"));
  assert.ok(matchesBrand({ name: "Pixel 8" }, "Google"));
  assert.ok(
    matchesBrand({ name: "Screen replacement", brand: "Samsung" }, "Displays"),
  );
});
test("repair, sale and conversation alerts open the corresponding destinations", () => {
  assert.equal(
    target({ entity_type: "conversation", entity_id: "c" }),
    "/community?conversation=c",
  );
  assert.equal(
    target({ entity_type: "repair", message: "New repair request" }),
    "/repairer/dashboard",
  );
  assert.equal(
    target({ entity_type: "repair", entity_id: "a" }),
    "/tracking?requestId=a",
  );
  assert.equal(target({ entity_type: "sale" }), "/vendor-shop?section=orders");
  assert.equal(target({ entity_type: "delivery" }), "/delivery");
});
test("notification categories respect independent preferences", () => {
  for (const [type, key] of Object.entries({
    like: "community_notifications",
    repair_update: "repair_updates",
    order_update: "commerce_notifications",
    message: "message_notifications",
  })) {
    assert.ok(showAlert({ type }, null));
    assert.equal(showAlert({ type }, { [key]: false }), false);
  }
});
