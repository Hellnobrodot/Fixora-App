type Row = [string, string, number, number];
export function closest(rows: Row[], lat: number, lon: number) {
  const rad = Math.PI / 180;
  return rows
    .map((row) => {
      const d =
        Math.sin(((row[2] - lat) * rad) / 2) ** 2 +
        Math.cos(lat * rad) *
          Math.cos(row[2] * rad) *
          Math.sin(((row[3] - lon) * rad) / 2) ** 2;
      return { row, d };
    })
    .filter((p) => p.d <= Math.sin(50 / 12742) ** 2)
    .sort((a, b) => a.d - b.d)
    .slice(0, 30)
    .map((p) => p.row);
}
