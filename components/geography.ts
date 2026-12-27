export type Point = { latitude: number; longitude: number };
export const inBounds = (p: Point) =>
  p.latitude >= 4.5 &&
  p.latitude <= 11.3 &&
  p.longitude >= -3.3 &&
  p.longitude <= 1.3;
export function tile(p: Point, z: number) {
  const n = 2 ** z;
  return {
    x: ((p.longitude + 180) / 360) * n,
    y:
      ((1 - Math.asinh(Math.tan((p.latitude * Math.PI) / 180)) / Math.PI) * n) /
      2,
  };
}
export function offset(p: Point, dx: number, dy: number, z: number) {
  const { x, y } = tile(p, z),
    n = 2 ** z;
  return {
    latitude:
      (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + dy)) / n))) * 180) /
      Math.PI,
    longitude: ((x + dx) * 360) / n - 180,
  };
}
