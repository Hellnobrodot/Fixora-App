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
    true,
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
    "/chat?thread=c",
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
test("in-app package and live alerts open the resource directly",()=>{
 for(const entity_type of ["sale","parcel","order"])assert.equal(target({entity_type,entity_id:"a"}),"/parcel?id=a");
 assert.equal(target({entity_type:"live",entity_id:"b"}),"/community?live=b");
 assert.equal(showAlert({type:"system",entity_type:"live"},{community_notifications:false}),false);
});
test('new repair and delivery alerts preserve the exact request ID',()=>{
 assert.equal(target({entity_type:'repair',message:'New repair request',entity_id:'job'}),'/tracking?requestId=job')
 assert.equal(target({entity_type:'delivery',entity_id:'trip'}),'/delivery?request=trip')
})
test('order support notices open the matching case history',()=>{
 for(const kind of ['repair','order','delivery'])assert.equal(target({entity_type:'support_'+kind,entity_id:'id'}),'/report-order?kind='+kind+'&id=id')
})
test("offer alerts open the offer inbox",()=>assert.equal(target({entity_type:"best_offer",entity_id:"b"}),"/offers"));
import { tapData } from "../data/notificationTap.ts";
test("notification taps survive Android cold launch and local chat previews",()=>{
  const tap = request=>tapData({notification:{request}});
  assert.equal(tap({content:{data:{notificationId:"notice"}}}).notificationId,"notice");
  assert.equal(tap({trigger:{remoteMessage:{data:{body:'{"callId":"ring"}'}}}}).callId,"ring");
  assert.equal(tap({identifier:"msg",content:{data:{actions:"fixoraChat"}}}).notificationId,"msg");
  assert.deepEqual(tap({content:{data:{body:"invalid"}}}).notificationId,undefined);
});
