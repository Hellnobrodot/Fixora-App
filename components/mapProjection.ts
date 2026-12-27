// Project real vector tile footprints into a pitched camera, with heights in metres.
export function draw(
  tiles: any[],
  centre: { x: number; y: number },
  scale: number,
  pitch: boolean,
  z: number,
) {
  const paths = { water: "", roads: "", main: "", wall: "", roof: "" };
  const labels: { x: number; y: number; text: string }[] = [];
  for (const { layers, x, y } of tiles) {
    for (const key of [
      "water",
      "transportation",
      "building",
      "place",
      "transportation_name",
      "poi",
    ]) {
      const layer = layers[key];
      if (!layer || (key === "building" && scale < 800)) continue;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i),
          attr = f.properties;
        if (f.type === 1 || key === "transportation_name") {
          if (!attr.name || labels.length >= 16) continue;
          const point = f.loadGeometry()[0]?.[0];
          if (!point) continue;
          const u = 180 + (x - centre.x + point.x / layer.extent) * scale,
            v =
              132 +
              (y - centre.y + point.y / layer.extent) *
                scale *
                (pitch ? 0.65 : 1);
          if (
            u > 30 &&
            u < 330 &&
            v > 18 &&
            v < 242 &&
            !labels.some(
              (l) => Math.abs(l.x - u) < 115 && Math.abs(l.y - v) < 31,
            )
          )
            labels.push({ x: u, y: v, text: String(attr.name).slice(0, 23) });
          continue;
        }
        if (key === "transportation" && f.type !== 2) continue;
        for (const ring of f.loadGeometry()) {
          const pts = ring.map((p: any) => [
            Math.round(180 + (x - centre.x + p.x / layer.extent) * scale),
            Math.round(
              132 +
                (y - centre.y + p.y / layer.extent) *
                  scale *
                  (pitch ? 0.65 : 1),
            ),
          ]);
          if (
            !pts.length ||
            pts.every(([u]: number[]) => u < 0) ||
            pts.every(([u]: number[]) => u > 360) ||
            pts.every(([, v]: number[]) => v < 0) ||
            pts.every(([, v]: number[]) => v > 310)
          )
            continue;
          const line = "M" + pts.join("L");
          if (key === "water") paths.water += line + "Z";
          else if (key === "transportation")
            paths[
              /primary|secondary|trunk|motorway/.test(attr.class)
                ? "main"
                : "roads"
            ] += line;
          else {
            const h = pitch
              ? Math.min(
                  42,
                  Math.max(
                    2,
                    Math.round(
                      ((+attr.render_height || 4) * scale * 2 ** z) / 40075000,
                    ),
                  ),
                )
              : 0;
            if (h)
              for (let j = 1; j < pts.length; j++) {
                const [a, b] = pts[j - 1],
                  [c, d] = pts[j];
                paths.wall +=
                  "M" +
                  a +
                  "," +
                  b +
                  "L" +
                  c +
                  "," +
                  d +
                  "v-" +
                  h +
                  "L" +
                  a +
                  "," +
                  (b - h) +
                  "Z";
              }
            paths.roof +=
              "M" + pts.map(([a, b]: number[]) => [a, b - h]).join("L") + "Z";
          }
        }
      }
    }
  }
  return { paths, labels };
}
