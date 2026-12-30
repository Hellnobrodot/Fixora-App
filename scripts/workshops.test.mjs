import test from "node:test";
import assert from "node:assert/strict";
import { workshops } from "../data/workshops.ts";
test("regional workshop coverage and private routing", () => {
  const a = "50e26b2b-b052-4c6b-aba3-f96a90bad228",
    b = "b606a4f6-c9df-4e10-b1d6-b3c415c77875";
  const rows = workshops(a),
    regions = Object.groupBy(rows, (r) => r.service_area.split(", ")[1]);
  assert.equal(Object.keys(regions).length, 16);
  assert.equal(regions["Greater Accra"].length, 20);
  assert(Object.values(regions).every((group) => group.length >= 2));
  assert.equal(new Set(rows.map((r) => r.business_name)).size, 51);
  assert(
    rows.every((r) => r.user_id === b && r.services.length && !r.is_verified),
  );
  assert(workshops(b).every((r) => r.user_id === a));
  assert.deepEqual(workshops("another account"), []);
});
