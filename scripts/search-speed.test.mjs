import test from "node:test";
import assert from "node:assert/strict";
import {
  matching,
  results,
  facetCounts,
  rangeCount,
} from "../data/marketSearch.ts";

test("facet and slider counts match the full search including quotes and price boundaries", () => {
  const rows = Array.from({ length: 400 }, (_, id) => ({
    id,
    price: id % 9 ? id : null,
    fields: {
      Location: "Place " + (id % 35),
      Type: id % 2 ? "Products" : "Services",
    },
    title: "Phone " + id,
    search: "phone " + id,
  }));
  const f = { Location: ["Place 5"], Type: ["Products"], Price: ["12", "199"] };
  const counts = facetCounts(rows, "phone", f, "Location");
  for (let i = 0; i < 35; i++) {
    const place = "Place " + i;
    assert.equal(
      counts.get(place) || 0,
      results(rows, "phone", { ...f, Location: [place] }).length,
    );
  }
  const candidates = matching(rows, "phone", { ...f, Price: [] });
  for (const price of [
    ["", ""],
    ["", "0"],
    ["0", ""],
    ["5", "75"],
    ["97", "97"],
  ]) {
    assert.equal(
      rangeCount(candidates, ...price),
      results(rows, "phone", { ...f, Price: price }).length,
    );
  }
});

test("overlapping search loads share one request, cache resets with account", async () => {
  const { default: ts } = await import("typescript");
  const { readFileSync } = await import("node:fs");
  const code = ts.transpileModule(readFileSync("data/catalog.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  let user = "one",
    switchAccount,
    loads = 0,
    reads = 0;
  const repo = {
    listProducts: async () => {
      loads++;
      return [{ seller_id: "a" }];
    },
  };
  const client = {
    rpc: async () => ({ data: [] }),
    from: () => ({
      select() {
        return this;
      },
      order: async () => ({ data: [] }),
      in: async () => ({ data: [] }),
    }),
  };
  const mocks = {
    "./device": {
      onAccount: (fn) => (switchAccount = fn),
      currentAccount: () => user,
      read: () => {
        reads++;
        return [];
      },
      save: () => true,
    },
    "./marketSearch": { listing: (x) => x },
    "./fixoraRepository": repo,
    "../supabase": { supabase: client },
  };
  const mod = {};
  new Function("exports", "require", code)(mod, (k) => mocks[k]);
  mod.cachedCatalog();
  mod.cachedCatalog();
  assert.equal(reads, 1);
  await Promise.all([mod.catalog(), mod.catalog(), mod.catalog(true)]);
  assert.equal(loads, 1);
  assert.equal(mod.cachedCatalog().length, 1);
  user = "two";
  switchAccount();
  assert.deepEqual(mod.cachedCatalog(), []);
  assert.equal(reads, 2);
});
