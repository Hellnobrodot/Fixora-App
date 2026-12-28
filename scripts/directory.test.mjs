import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inBounds } from "../components/geography.ts";
import { getProductCatalogModels } from "../constants/productCatalog.ts";
const data = (file) =>
  JSON.parse(
    readFileSync(new URL("../assets/" + file + ".json", import.meta.url)),
  );
test("built-in locations contain valid worldwide coordinates", () => {
  const countries = data("nations"),
    places = data("places");
  assert.ok(Object.keys(countries).length >= 249);
  for (const [, latitude, longitude] of Object.values(countries))
    assert.ok(inBounds({ latitude, longitude }));
  for (const [, code, latitude, longitude] of places) {
    assert.ok(countries[code], code);
    assert.ok(inBounds({ latitude, longitude }));
  }
  for (const city of [
    "Accra",
    "Tokyo",
    "Sydney",
    "London",
    "Lagos",
    "São Paulo",
  ])
    assert.ok(
      places.some((p) => p[0] === city),
      city,
    );
});
test("brand selection never substitutes Apple for an unknown model", () => {
  assert.deepEqual(getProductCatalogModels("phones", "not-listed"), []);
  for (const brand of [
    "Infinix",
    "itel",
    "Xiaomi",
    "Huawei",
    "OPPO",
    "Motorola",
    "Nokia",
    "OnePlus",
  ]) {
    const models = getProductCatalogModels("phones", brand);
    assert.ok(models.length);
    assert.ok(models.every((p) => !p.name.includes("iPhone")));
  }
});
