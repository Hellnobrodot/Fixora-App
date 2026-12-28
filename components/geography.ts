export type Point = { latitude: number; longitude: number };
export const inBounds = (p: Point) =>
  Math.abs(p.latitude)<=90 && Math.abs(p.longitude)<=180;
export function tile(p: Point, z: number) {
  const n = 2 ** z;
  return {
    x: ((p.longitude + 180) / 360) * n,
    y:
      ((1 - Math.asinh(Math.tan((Math.max(-85.05112878,Math.min(85.05112878,p.latitude)) * Math.PI) / 180)) / Math.PI) * n) /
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
    longitude: (((x+dx)*360/n)%360+360)%360-180,
  };
}
