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
import { sellerAreas } from "../data/listingDetails.ts";
test("only exact models receive confirmed capacities", () => {
  assert.deepEqual(storageChoices("Test · iPad Mini 2021 Starlight"), [
    "64GB",
    "256GB",
  ]);
  assert.deepEqual(storageChoices("Apple iPhone 18 Pro Max (US)"), [
    "256GB",
    "512GB",
    "1TB",
    "2TB",
  ]);
  for (const name of ["iPhone 18", "Pixel 7 series", "constructor", "Other"])
    assert.deepEqual(storageChoices(name), []);
  assert.deepEqual(storageChoices("Google Pixel 7a"), ["128GB"]);
  assert.deepEqual(storageChoices("Samsung Galaxy S24+"), ["256GB", "512GB"]);
  assert.deepEqual(storageChoices("iPhone 14 Plus"), [
    "128GB",
    "256GB",
    "512GB",
  ]);
});
test("usual towns first, address lines excluded", () => {
  assert.deepEqual(
    sellerAreas(
      ["Accra", "Tema", "tema", "22 Lake Road", "Beach Street"],
      ["Madina, Ghana", "Accra"],
    ),
    ["Tema", "Accra", "Madina"],
  );
});
import { deviceCatalog } from "../data/listingDetails.ts";
import { getProductCatalogBrands } from "../constants/productCatalog.ts";
import { readFileSync } from "node:fs";
test("every named upload brand has exact models with consistent database capacities", () => {
  const sql = readFileSync(
    new URL(
      "../supabase/migrations/20270106170000_catalog_variants.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const seen = new Set();
  for (const category of ["phones", "tablets", "computers"]) {
    for (const brand of getProductCatalogBrands(category).filter(
      (b) => b !== "Other",
    )) {
      const models = deviceCatalog[category + "|" + brand];
      assert(Object.keys(models).length > 0);
      for (const [model, options] of Object.entries(models)) {
        assert(!seen.has(model.toLowerCase()));
        seen.add(model.toLowerCase());
        assert(!model.endsWith(" series"));
        assert(
          options.length > 0 && options.every((x) => /^\d+[GT]B$/.test(x)),
        );
        assert.deepEqual(storageChoices(model, brand, category), options);
        const rule = sql
          .split("\n")
          .find(
            (line) =>
              line.includes("'" + model.toLowerCase() + "'") &&
              line.includes("then array"),
          );
        assert(rule, model);
        assert.deepEqual(
          JSON.parse(rule.split("then array")[1].replaceAll("'", '"')),
          options,
        );
      }
    }
  }
  assert.deepEqual(storageChoices("iPhone 15", "Samsung", "phones"), []);
  assert.deepEqual(storageChoices("Galaxy S20+", "Samsung", "phones"), [
    "128GB",
  ]);
  assert.deepEqual(storageChoices("Galaxy S20+ 5G", "Samsung", "phones"), [
    "128GB",
    "256GB",
    "512GB",
  ]);
});
