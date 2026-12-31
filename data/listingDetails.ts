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
// https://support.apple.com/en-gb/108044 and https://support.apple.com/en-us/111886
// https://support.google.com/pixelphone/answer/7158570 and Samsung Galaxy S launch specifications.
const capacities: Record<string, string[]> = {
  "iphone duo": ["256GB", "512GB", "1TB", "2TB"],
  "iphone 18 pro max": ["256GB", "512GB", "1TB", "2TB"],
  "iphone 18 pro": ["256GB", "512GB", "1TB", "2TB"],
  "iphone 17e": ["256GB", "512GB"],
  "iphone 17 pro max": ["256GB", "512GB", "1TB", "2TB"],
  "iphone 17 pro": ["256GB", "512GB", "1TB"],
  "iphone 17": ["256GB", "512GB"],
  "iphone air": ["256GB", "512GB", "1TB"],
  "iphone 16e": ["128GB", "256GB", "512GB"],
  "iphone 16 pro max": ["256GB", "512GB", "1TB"],
  "iphone 16 pro": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 16 plus": ["128GB", "256GB", "512GB"],
  "iphone 16": ["128GB", "256GB", "512GB"],
  "iphone 15 pro max": ["256GB", "512GB", "1TB"],
  "iphone 15 pro": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 15 plus": ["128GB", "256GB", "512GB"],
  "iphone 15": ["128GB", "256GB", "512GB"],
  "iphone 14 pro max": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 14 pro": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 14 plus": ["128GB", "256GB", "512GB"],
  "iphone 14": ["128GB", "256GB", "512GB"],
  "iphone se (3rd generation)": ["64GB", "128GB", "256GB"],
  "iphone 13 pro max": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 13 pro": ["128GB", "256GB", "512GB", "1TB"],
  "iphone 13": ["128GB", "256GB", "512GB"],
  "iphone 13 mini": ["128GB", "256GB", "512GB"],
  "iphone 12 pro max": ["128GB", "256GB", "512GB"],
  "iphone 12 pro": ["128GB", "256GB", "512GB"],
  "iphone 12": ["64GB", "128GB", "256GB"],
  "iphone 12 mini": ["64GB", "128GB", "256GB"],
  "iphone se (2nd generation)": ["64GB", "128GB", "256GB"],
  "iphone 11 pro": ["64GB", "256GB", "512GB"],
  "iphone 11 pro max": ["64GB", "256GB", "512GB"],
  "iphone 11": ["64GB", "128GB", "256GB"],
  "iphone xs": ["64GB", "256GB", "512GB"],
  "iphone xs max": ["64GB", "256GB", "512GB"],
  "iphone xr": ["64GB", "128GB", "256GB"],
  "iphone x": ["64GB", "256GB"],
  "iphone 8": ["64GB", "128GB", "256GB"],
  "iphone 8 plus": ["64GB", "128GB", "256GB"],
  "iphone 7": ["32GB", "128GB", "256GB"],
  "iphone 7 plus": ["32GB", "128GB", "256GB"],
  "iphone se (1st generation)": ["16GB", "32GB", "64GB", "128GB"],
  "iphone 6s": ["16GB", "32GB", "64GB", "128GB"],
  "iphone 6s plus": ["16GB", "32GB", "64GB", "128GB"],
  "iphone 6": ["16GB", "32GB", "64GB", "128GB"],
  "iphone 6 plus": ["16GB", "64GB", "128GB"],
  "iphone 5s": ["16GB", "32GB", "64GB"],
  "iphone 5c": ["8GB", "16GB", "32GB"],
  "iphone 5": ["16GB", "32GB", "64GB"],
  "iphone 4s": ["8GB", "16GB", "32GB", "64GB"],
  "iphone 4": ["8GB", "16GB", "32GB"],
  "iphone 3gs": ["8GB", "16GB", "32GB"],
  "iphone 3g": ["8GB", "16GB"],
  "iphone 2g": ["4GB", "8GB", "16GB"],
  "pixel 11 pro fold": ["256GB", "512GB", "1TB"],
  "pixel 10a": ["128GB", "256GB"],
  "pixel 10 pro fold": ["256GB", "512GB", "1TB"],
  "pixel 10 pro xl": ["256GB", "512GB", "1TB"],
  "pixel 10 pro": ["128GB", "256GB", "512GB", "1TB"],
  "pixel 10": ["128GB", "256GB"],
  "pixel 9a": ["128GB", "256GB"],
  "pixel 9 pro fold": ["256GB", "512GB"],
  "pixel 9 pro xl": ["128GB", "256GB", "512GB", "1TB"],
  "pixel 9 pro": ["128GB", "256GB", "512GB", "1TB"],
  "pixel 9": ["128GB", "256GB"],
  "pixel 8a": ["128GB", "256GB"],
  "pixel 8 pro": ["128GB", "256GB", "512GB", "1TB"],
  "pixel 8": ["128GB", "256GB"],
  "pixel 7a": ["128GB"],
  "pixel 7 pro": ["128GB", "256GB", "512GB"],
  "pixel 7": ["128GB", "256GB"],
  "pixel 6a": ["128GB"],
  "pixel 6 pro": ["128GB", "256GB", "512GB"],
  "pixel 6": ["128GB", "256GB"],
  "ipad mini 2021": ["64GB", "256GB"],
  "galaxy s21": ["128GB", "256GB"],
  "galaxy s21+": ["128GB", "256GB"],
  "galaxy s22": ["128GB", "256GB"],
  "galaxy s22+": ["128GB", "256GB"],
  "galaxy s22 ultra": ["128GB", "256GB", "512GB", "1TB"],
  "galaxy s23": ["128GB", "256GB"],
  "galaxy s23+": ["256GB", "512GB"],
  "galaxy s23 ultra": ["256GB", "512GB", "1TB"],
  "galaxy s24": ["128GB", "256GB"],
  "galaxy s24+": ["256GB", "512GB"],
  "galaxy s24 ultra": ["256GB", "512GB", "1TB"],
  "galaxy s25": ["128GB", "256GB", "512GB"],
  "galaxy s25+": ["256GB", "512GB"],
  "galaxy s25 ultra": ["256GB", "512GB", "1TB"],
};
export function storageChoices(model: string) {
  const key = model
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(apple|samsung|google) /, "")
    .replace(/ \(us\)$/, "")
    .replace(/ plus$/, "+")
    .replace(/^iphone (\d+)\+$/, "iphone $1 plus")
    .replace(/^iphone 18 duo$/, "iphone duo")
    .replace(
      /^(?:.* · )?ipad mini (?:2021|6|6th generation)(?: starlight| pink| purple| space gray)?$/,
      "ipad mini 2021",
    );
  return Object.hasOwn(capacities, key) ? [...capacities[key]] : [];
}
export function sellerAreas(history: unknown[], defaults: unknown[]) {
  const counts = new Map<string, number>(),
    names = new Map<string, string>();
  for (const [items, weight] of [
    [history, 1],
    [defaults, 0],
  ] as const) {
    for (const raw of items) {
      if (typeof raw !== "string") continue;
      const name = raw.split(",")[0].trim().replace(/\s+/g, " "),
        key = name.toLowerCase();
      if (
        !/^[\p{L}][\p{L} .’'-]{1,59}$/u.test(name) ||
        /\b(street|road|lane|avenue|house|apt|block|building|st|rd|flat|box)\b/i.test(
          name,
        )
      )
        continue;
      if (!names.has(key)) names.set(key, name);
      counts.set(key, (counts.get(key) || 0) + weight);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => names.get(k)!);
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
