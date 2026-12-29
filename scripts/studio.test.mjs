import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Exercise the same preference and pin hooks with in-memory native adapters.
function load(path, adapters) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const out = {};
  new Function("exports", "require", outputText)(out, (name) => {
    assert.ok(name in adapters, name);
    return adapters[name];
  });
  return out;
}
test("Live, likes and quiet hours affect only selected in-app banners, isolated by account", () => {
  let uid = "first";
  const store = new Map();
  const prefs = load("data/localPreferences.ts", {
    react: {},
    "./device": {
      currentAccount: () => uid,
      onAccount: () => {},
      read: () => store.get(uid),
      save: (_, value) => store.set(uid, value),
    },
  });
  prefs.changePreference("like", false);
  prefs.changePreference("live", false);
  assert.equal(prefs.allowBanner("like", "post"), false);
  assert.equal(prefs.allowBanner("system", "live"), false);
  assert.equal(prefs.allowBanner("follow", "profile"), true);
  prefs.changePreference("quiet", true);
  assert.equal(prefs.allowBanner("order_update", "sale"), true);
  assert.equal(prefs.allowBanner("repair_update", "repair"), true);
  uid = "second";
  assert.equal(prefs.allowBanner("like", "post"), true);
  assert.equal(prefs.preferences().quiet, false);
  uid = "first";
  assert.equal(prefs.preferences().like, false);
});
for (const kind of ["chat", "group"])
  test(kind + " pins are limited to three and preserve unpinned order", () => {
    let state = [],
      alerts = 0;
    const { usePins } = load("components/Pins.ts", {
      react: {
        useState: () => [
          state,
          (x) => {
            state = x;
          },
        ],
        useEffect: () => {},
      },
      "react-native": { Alert: { alert: () => alerts++ } },
      "@react-native-async-storage/async-storage": {
        default: {
          setItem: async (k) => assert.equal(k, "pins:" + kind + ":user"),
        },
      },
    });
    const pins = () => usePins("user", kind);
    const rows = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
    for (const id of ["c", "e", "b", "d"]) pins().toggle(id);
    assert.equal(alerts, 1);
    assert.deepEqual(
      pins()
        .sorted(rows)
        .map((i) => i.id),
      ["b", "e", "c", "a", "d"],
    );
    pins().toggle("b");
    pins().toggle("d");
    assert.equal(pins().has("b"), false);
    assert.deepEqual(
      pins()
        .sorted(rows)
        .map((i) => i.id),
      ["d", "e", "c", "a", "b"],
    );
  });
