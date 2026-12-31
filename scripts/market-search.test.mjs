import test from "node:test";
import assert from "node:assert/strict";
import { listing, results } from "../data/marketSearch.ts";
const rows = [
  listing(
    {
      name: "iPhone 15 Pro 256 GB",
      price: 1800,
      description: "Used · MTN",
      brand: "Apple",
    },
    { location: "Tema, Ghana" },
  ),
  listing(
    {
      name: "iPhone 15",
      price: 2100,
      description: "New",
      auction_enabled: true,
      current_bid: 1750,
    },
    { location: "Madina" },
  ),
  listing(
    {
      title: "Battery repair",
      owner_id: "a",
      details: "Apple iPhone 15",
      low: 200,
    },
    { full_name: "Ama Mensah" },
  ),
  listing({ title: "Phone setup", owner_id: "b" }, {}),
];
test("search combines text and marketplace facets", () => {
  assert.deepEqual(
    results(rows, "iPhone 15", {
      Storage: ["256GB"],
      Condition: ["used"],
      Location: ["Tema"],
      Network: ["MTN"],
    }),
    [rows[0]],
  );
  assert.deepEqual(results(rows, "ama", { Type: ["Services"] }), [rows[2]]);
  assert.equal(
    results(rows, "", { "Buying format": ["Auction"] })[0].price,
    1750,
  );
});
test("price bounds include endpoints and exclude quote-only services", () => {
  assert.deepEqual(
    results(rows, "", { Price: ["200", "1800"], Sort: ["Highest price"] }),
    [rows[0], rows[1], rows[2]],
  );
  assert.equal(results(rows, "", { Type: ["Services"] }).length, 2);
});
test("factory locked filter separates devices and services from unlocked phones",()=>{
 const items=[listing({name:"Factory unlocked iPhone"},{}),listing({name:"iPhone",listing_details:{Network:"Factory locked"}},{}),listing({owner_id:"shop",title:"Factory locked phone · Carrier unlocking"}, {})]
 assert.deepEqual(results(items,"",{Network:["Factory locked"]}),items.slice(1))
 assert.deepEqual(results(items,"",{Network:["Factory unlocked"]}),items.slice(0,1))
})
