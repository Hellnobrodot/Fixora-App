export const sortOptions = [
  "Best Match",
  "Lowest price",
  "Highest price",
  "Ending soonest",
  "Newly listed",
  "Nearest first",
];
export function listing(x: any, owner: any) {
  const service = !!x.owner_id,
    title = x.title || x.name,
    details = x.details || x.description || "",
    body = title + " " + details;
  const attr = (re: RegExp) => body.match(re)?.[0] || "";
  const detailsMap = x.listing_details || {};
  const location =
    detailsMap.Location?.trim() ||
    owner?.location ||
    x.shop_profile?.operating_area ||
    "";
  const price = service
    ? x.low
    : x.auction_enabled && x.current_bid
      ? x.current_bid
      : x.price;
  const fields: Record<string, string> = {
    Type: service ? "Services" : "Products",
    "Buying format": service
      ? "Request quote"
      : x.auction_enabled
        ? "Auction"
        : "Buy it now",
    Condition: service
      ? ""
      : attr(
          /\b(excellent[ -]+refurbished|very good[ -]+refurbished|good[ -]+refurbished|open box|refurbished|for parts|used|new)\b/i,
        ).toLowerCase(),
    Category: x.category || (service ? "Services" : ""),
    Network: attr(
      /\b(factory locked|carrier locked|factory unlocked|network unlocked|unlocked|MTN|Telecel|AT|T-Mobile|Vodafone)\b/i,
    ).replace(/^carrier locked$/i,"Factory locked").replace(/^at$/i, (m) => (m === "AT" ? m : "")),
    Storage: attr(/\b\d+\s?(?:gb|tb)\b/i)
      .toUpperCase()
      .replace(/\s/g, ""),
    Model: attr(
      /\b(?:iphone|galaxy|pixel|ipad)\s?[a-z]?\d+(?:\s?(?:pro max|ultra|pro|plus|mini))?\b/i,
    ),
    Brand: x.brand || "",
    Location: location.split(",")[0],
    Delivery: attr(
      /\b(free delivery|pickup|delivery available|collection only)\b/i,
    ),
  };
  for (const k of [
    "Condition",
    "Network",
    "Storage",
    "Category",
    "Model",
    "Brand",
    "Delivery",
  ]) {
    const t = detailsMap[k]?.trim();
    if (t)
      fields[k] =
        k === "Storage"
          ? t.replace(/\s/g, "").toUpperCase()
          : k === "Condition"
            ? t.toLowerCase()
            : t;
  }
  return {
    ...x,
    title,
    service,
    details,
    price: price == null ? null : Number(price),
    location,
    fields,
    owner,
    search: [body, owner?.full_name, location, ...Object.values(fields)]
      .join(" ")
      .toLowerCase(),
  };
}
export type Filters = Record<string, string[]>;
export function matching(rows: any[], query: string, f: Filters) {
  const [low, high] = f.Price || [],
    q = query.toLowerCase().trim();
  const terms = q.split(/\s+/);
  const fields = Object.keys(f).filter(
    (k) => k !== "Price" && k !== "Sort" && f[k].length,
  );
  return rows.filter(
    (x) =>
      terms.every((w) => x.search.includes(w)) &&
      (!low || (x.price != null && x.price >= Number(low))) &&
      (!high || (x.price != null && x.price <= Number(high))) &&
      fields.every((k) => f[k].includes(x.fields[k])),
  );
}
export function results(rows: any[], query: string, f: Filters) {
  const valid = matching(rows, query, f),
    sort = f.Sort?.[0],
    q = query.toLowerCase().trim();
  const score = (x: any) =>
    sort === sortOptions[1]
      ? (x.price ?? Infinity)
      : sort === sortOptions[2]
        ? x.price == null
          ? Infinity
          : -x.price
        : sort === sortOptions[3]
          ? Date.parse(x.auction_ends_at) || Infinity
          : sort === sortOptions[4]
            ? -Date.parse(x.created_at)
            : sort === sortOptions[5]
              ? (x.km ?? Infinity)
              : x.title.toLowerCase().startsWith(q)
                ? 0
                : x.title.toLowerCase().includes(q)
                  ? 1
                  : 2;
  return valid.sort((a, b) => score(a) - score(b));
}

export function facetCounts(
  rows: any[],
  query: string,
  draft: Filters,
  panel: string,
) {
  const counts = new Map<string, number>();
  if (!panel || ["Filter", "Sort", "Price"].includes(panel)) return counts;
  for (const row of matching(rows, query, { ...draft, [panel]: [] })) {
    const value = row.fields[panel];
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}
export function rangeCount(rows: any[], min: string, max: string) {
  if (!min && !max) return rows.length;
  const low = min ? Number(min) : -Infinity,
    high = max ? Number(max) : Infinity;
  let count = 0;
  for (const row of rows)
    if (row.price != null && row.price >= low && row.price <= high) count++;
  return count;
}
