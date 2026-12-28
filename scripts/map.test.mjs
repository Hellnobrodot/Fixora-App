import test from "node:test";
import assert from "node:assert/strict";
import { tile, offset, inBounds } from "../components/geography.ts";
import { draw } from "../components/mapProjection.ts";
test("Accra map tile, drag and inverse projection", () => {
  assert.equal(inBounds({latitude:91,longitude:0}),false);assert.equal(inBounds({latitude:-33,longitude:151}),true);
  const p = { latitude: 5.56, longitude: -0.187 },
    t = tile(p, 14);
  assert.equal(Math.floor(t.x), 8183);
  assert.equal(Math.floor(t.y), 7938);
  const q = offset(offset(p, 1, 2, 14), -1, -2, 14);
  assert.ok(
    Math.abs(q.latitude - p.latitude) < 1e-7 &&
      Math.abs(q.longitude - p.longitude) < 1e-7,
  );
  assert.equal(inBounds({ latitude: 0, longitude: 0 }), true);
});
test("pitch projects footprint heights while street mode remains flat", () => {
  const buildings = {
    length: 1,
    feature: () => ({
      type: 3,
      extent: 1024,
      properties: { render_height: 12 },
      loadGeometry: () => [
        [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
          { x: 10, y: 0 },
          { x: 0, y: 0 },
        ],
      ],
    }),
  };
  const render = (pitch) =>
    draw(
      [{ layers: { building: buildings }, x: 1, y: 1 }],
      { x: 1, y: 1 },
      1024,
      pitch,
      14,
    );
  assert.equal(render(false).paths.wall, "");
  assert.match(render(true).paths.wall, /v-5/);
});
