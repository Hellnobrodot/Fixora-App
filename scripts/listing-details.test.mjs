import test from "node:test";
import assert from "node:assert/strict";
import { moveRange, storageChoices } from "../data/listingDetails.ts";
import { listing, results } from "../data/marketSearch.ts";
test("capacity options follow model", () => {
  for (const m of [
    "iPhone 18",
    "iPhone 18 Pro Max (US)",
    "Apple iPhone 18 Pro",
    "Galaxy S25 Ultra",
  ])
    assert(!storageChoices(m).includes("128GB"));
  assert(storageChoices("iPhone 15").includes("128GB"));
  assert(!storageChoices("iPhone 15 Pro Max").includes("128GB"));
});
test("slider holds selected thumb and bounds", () => {
  assert.deepEqual(moveRange([0, 500], 1, 60, 200, 500), [0, 150]);
  assert.deepEqual(moveRange([40, 180], 0, 140, 200, 500), [180, 180]);
  assert.deepEqual(moveRange([40, 180], 1, -12, 200, 500), [40, 40]);
});
test("selected values override loose text", () => {
  const p = listing(
    {
      name: "Apple iPhone 18",
      description: "Used in a new box",
      listing_details: {
        Condition: "Open box",
        Storage: "512GB",
        Location: "Tema",
        Network: "Telecel",
        Delivery: "Pickup",
      },
    },
    { location: "Accra" },
  );
  assert.equal(
    results([p], "512GB", {
      Condition: ["open box"],
      Network: ["Telecel"],
      Location: ["Tema"],
    }).length,
    1,
  );
});
