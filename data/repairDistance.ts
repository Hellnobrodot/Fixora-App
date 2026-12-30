type Point = { latitude: number; longitude: number };
// Approximate neighbourhood centres, never workshop street addresses.
const areas: Record<string, [number, number]> = {
  Accra: [5.556, -0.197],
  Tema: [5.67, -0.016],
  Kaneshie: [5.56, -0.24],
  Amasaman: [5.703, -0.3],
  Madina: [5.674, -0.167],
  Ablekuma: [5.607, -0.317],
  "East Legon": [5.635, -0.151],
  Osu: [5.557, -0.182],
  Dansoman: [5.544, -0.264],
  Nungua: [5.602, -0.078],
  Teshie: [5.583, -0.107],
  Adenta: [5.704, -0.166],
  Ashaiman: [5.699, -0.034],
  Spintex: [5.629, -0.103],
  Lapaz: [5.608, -0.247],
  Achimota: [5.617, -0.229],
  Weija: [5.568, -0.337],
  Dome: [5.65, -0.235],
  Pokuase: [5.685, -0.284],
  Kokomlemle: [5.572, -0.211],
  Kasoa: [5.534, -0.423],
  "Cape Coast": [5.105, -1.247],
  Winneba: [5.352, -0.624],
  Kumasi: [6.689, -1.625],
  Obuasi: [6.202, -1.67],
  Koforidua: [6.094, -0.26],
  Nkawkaw: [6.55, -0.765],
  Takoradi: [4.895, -1.755],
  Tarkwa: [5.3, -1.99],
  "Sefwi Wiawso": [6.205, -2.485],
  Bibiani: [6.463, -2.32],
  Sunyani: [7.34, -2.326],
  Berekum: [7.45, -2.58],
  Techiman: [7.59, -1.94],
  Kintampo: [8.05, -1.73],
  Goaso: [6.8, -2.52],
  Bechem: [7.09, -2.03],
  Ho: [6.61, 0.47],
  Hohoe: [7.15, 0.47],
  Dambai: [8.07, 0.18],
  Jasikan: [7.41, 0.47],
  Tamale: [9.4, -0.84],
  Yendi: [9.44, -0.01],
  Nalerigu: [10.53, -0.37],
  Walewale: [10.35, -0.8],
  Damongo: [9.08, -1.82],
  Bole: [9.03, -2.49],
  Bolgatanga: [10.79, -0.85],
  Bawku: [11.06, -0.24],
  Wa: [10.06, -2.5],
  Lawra: [10.64, -2.89],
};
const lookup = new Map(
  Object.entries(areas).map(([k, v]) => [k.toLowerCase(), v]),
);
export function areaPoint(area: string) {
  for (const part of area.toLowerCase().split(/[,·/]/)) {
    const pair = lookup.get(part.trim());
    if (pair) return { latitude: pair[0], longitude: pair[1] };
  }
}
export function rankAreas(rows: any[], origin?: Point) {
  if (!origin) return rows;
  const k = Math.PI / 180;
  return rows
    .map((row) => {
      const p = areaPoint(row.service_area || row.profile?.location || "");
      if (!p) return row;
      const h =
        Math.sin(((p.latitude - origin.latitude) * k) / 2) ** 2 +
        Math.cos(p.latitude * k) *
          Math.cos(origin.latitude * k) *
          Math.sin(((p.longitude - origin.longitude) * k) / 2) ** 2;
      return { ...row, km: 12742 * Math.asin(Math.min(1, Math.sqrt(h))) };
    })
    .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
}
