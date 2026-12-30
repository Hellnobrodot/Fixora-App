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
import {areaPoint,rankAreas} from "../data/repairDistance.ts"
test("nearest areas include all 51 listings and leave unknown locations last",()=>{
 const rows=workshops("50e26b2b-b052-4c6b-aba3-f96a90bad228")
 for(const row of rows)assert.ok(areaPoint(row.service_area))
 for(const area of ["Madina","Tema","Wa","Kasoa","Tamale","Kaneshie"]){
 const ranked=rankAreas([{service_area:"Unlisted"},...rows],areaPoint(area))
 assert.equal(ranked[0].service_area.split(",")[0],area)
 assert.equal(ranked.at(-1).service_area,"Unlisted")
 assert(ranked[1].km>0)
 }
 assert.equal(rankAreas(rows),rows)
 assert.equal(rankAreas(rows,{latitude:5.672,longitude:-0.168})[0].service_area,"Madina, Greater Accra")
})
