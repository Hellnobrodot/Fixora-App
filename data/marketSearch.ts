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
    x.shop_profile?.location ||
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
      /\b(factory unlocked|network unlocked|unlocked|MTN|Telecel|AT|T-Mobile|Vodafone)\b/i,
    ).replace(/^at$/i, (m) => (m === "AT" ? m : "")),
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
export function results(rows: any[], query: string, f: Filters) {
  const [low, high] = f.Price || [],
    sort = f.Sort?.[0],
    q = query.toLowerCase().trim();
  const valid = rows.filter(
    (x) =>
      q.split(/\s+/).every((w) => x.search.includes(w)) &&
      (!low || (x.price != null && x.price >= Number(low))) &&
      (!high || (x.price != null && x.price <= Number(high))) &&
      Object.keys(f).every(
        (k) =>
          ["Price", "Sort"].includes(k) ||
          !f[k].length ||
          f[k].includes(x.fields[k]),
      ),
  );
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
