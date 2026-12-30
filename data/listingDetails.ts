export const conditions = [
  "New",
  "Open box",
  "Excellent - Refurbished",
  "Very good - Refurbished",
  "Good - Refurbished",
  "Used",
  "For parts or not working",
];
export const networks = [
  "Factory unlocked",
  "Network unlocked",
  "MTN",
  "Telecel",
  "AT",
  "AT&T",
  "Verizon",
  "T-Mobile",
  "Wi-Fi only",
];
export const delivery = [
  "Pickup",
  "Delivery available",
  "Free delivery",
  "Pickup and delivery",
];
export function storageChoices(model: string) {
  const name = model
    .trim()
    .toLowerCase()
    .replace(/^apple /, "")
    .replace(/ \(us\)$/, "");
  const groups: [RegExp, number[]][] = [
    [/^iphone (18( pro| pro max| duo)?|17e?)$/, [256, 512]],
    [/^iphone (17 pro max)$/, [256, 512, 1024, 2048]],
    [/^iphone (air|17 pro|1[56] pro max)$/, [256, 512, 1024]],
    [/^iphone 1[3-6] pro( max)?$/, [128, 256, 512, 1024]],
    [/^iphone 1[3-6](e| plus| mini)?$/, [128, 256, 512]],
    [/^iphone (7|7 plus)$/, [32, 128, 256]],
    [/^iphone (6s|6s plus|6|6 plus)$/, [16, 32, 64, 128]],
    [/^iphone (5s|5)$/, [16, 32, 64]],
    [/^iphone 5c$/, [8, 16, 32]],
    [/^iphone 4s$/, [8, 16, 32, 64]],
    [/^iphone (4|3gs)$/, [8, 16, 32]],
    [/^iphone 3g$/, [8, 16]],
    [/^iphone 12 pro( max)?$/, [128, 256, 512]],
    [/^iphone 11 pro( max)?$/, [64, 256, 512]],
    [/^iphone (11|12|12 mini|xr)$/, [64, 128, 256]],
    [/^iphone (xs|xs max)$/, [64, 256, 512]],
    [/^iphone 8( plus)?$/, [64, 128, 256]],
    [/^pixel 9 pro fold$/, [256, 512]],
    [/^iphone x$/, [64, 256]],
    [/^galaxy s2[345] ultra$/, [256, 512, 1024]],
    [/^galaxy s2[345](\+| plus)$/, [256, 512]],
    [/^galaxy s25$/, [128, 256, 512]],
    [/^galaxy s22 ultra$/, [128, 256, 512, 1024]],
    [/^galaxy s2[12](\+)?$/, [128, 256]],
    [/^pixel (7 pro)$/, [128, 256, 512]],
    [/^pixel (8 pro|9 pro|9 pro xl)$/, [128, 256, 512, 1024]],
    [/^galaxy s2[34]$/, [128, 256]],
    [/^pixel (7|8|8a|9)$/, [128, 256]],
  ];
  return (
    groups
      .find(([pattern]) => pattern.test(name))?.[1]
      .map((n) => (n >= 1024 ? n / 1024 + "TB" : n + "GB")) || []
  );
}
export function moveRange(
  start: [number, number],
  which: number,
  x: number,
  width: number,
  ceiling: number,
) {
  const n =
    Math.round(
      Math.min(1, Math.max(0, x / Math.max(1, width))) * ceiling * 100,
    ) / 100;
  return which === 0
    ? [Math.min(n, start[1]), start[1]]
    : [start[0], Math.max(n, start[0])];
}
