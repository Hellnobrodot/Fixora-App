import test from "node:test";
import assert from "node:assert/strict";
import {
  brands,
  symptoms,
  optionsFor,
  repairDetails,
} from "../constants/repairChoices.ts";
import { getProductCatalogModels } from "../constants/productCatalog.ts";
test("brand model suggestions are local and brand-specific", () => {
  const names = (b) => getProductCatalogModels("phones", b).map((m) => m.name);
  assert.ok(names("Apple").includes("iPhone 13 Pro"));
  assert.ok(names("Samsung").includes("Galaxy S24"));
  assert.ok(!names("Samsung").includes("iPhone 13 Pro"));
});
test("device and issue flows preserve selections for all supported categories", () => {
  for (const [category, list] of Object.entries(brands))
    for (const brand of list)
      for (const issue of Object.keys(symptoms)) {
        const [choice] = optionsFor(issue, category);
        const params = repairDetails(
          category,
          brand,
          "Custom device",
          issue,
          choice,
          "Note",
        );
        assert.deepEqual(params, {
          category,
          brand,
          model: "Custom device",
          issue,
          issueDetails: choice + " — Note",
        });
      }
});
test("no default device, stale symptom, or missing details for Other", () => {
  for (const [brand, model, choice] of [
    ["Apple", "", "Black display"],
    ["", "13", "Black display"],
    ["Apple", "13", "Swollen battery"],
    ["Apple", "13", "Other"],
  ])
    assert.equal(
      repairDetails("Phone", brand, model, "Broken screen", choice, ""),
      null,
    );
  assert.ok(optionsFor("Broken screen", "Laptop").includes("Broken hinge"));
  assert.ok(!optionsFor("Broken screen", "Laptop").includes("Ghost touch"));
});
