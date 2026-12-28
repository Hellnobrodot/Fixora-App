import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getProductCatalogModels,
  getProductCatalogBrands,
} from "../constants/productCatalog.ts";
import { brands } from "../constants/repairChoices.ts";
test("products and repairs share phone brands and bundled model PNGs", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url));
  const models = JSON.parse(read("../assets/models/sources.json"));
  const available = new Set(models.map(([name]) => name));
  for (const [name, , file] of models)
    assert.equal(
      read("../assets/models/" + file)
        .subarray(1, 4)
        .toString(),
      "PNG",
      name,
    );
  assert.deepEqual(getProductCatalogBrands("phones"), brands.Phone);
  for (const brand of brands.Phone.filter((b) => b !== "Other")) {
    for (const { name } of getProductCatalogModels("phones", brand)) {
      if (available.has(name) || name === "iPhone 18") continue;
      const path = name.replace("iPhone ", "").replaceAll(" ", "");
      assert.equal(
        read("../assets/devices/" + path + ".png")
          .subarray(1, 4)
          .toString(),
        "PNG",
        name,
      );
    }
  }
});
