const matchers: Record<string, RegExp> = {
  Apple: /\b(apple|iphone|ios)\b/i,
  Samsung: /\b(samsung|galaxy)\b/i,
  Google: /\b(google|pixel)\b/i,
  iPad: /apple|ipad/i,
  "Galaxy Tab": /samsung|galaxy tab/i,
  MacBook: /apple|macbook/i,
  Windows: /windows|asus|dell|lenovo|acer|\bhp\b|microsoft/i,
  Gaming: /gaming|alienware|legion|rog |predator/i,
  Displays: /display|screen|oled|lcd/i,
  Batteries: /batter/i,
  Boards: /board|pcb/i,
  Screwdrivers: /screwdriver|bit set/i,
  Soldering: /solder|heat gun/i,
  Testing: /multimeter|test|meter/i,
  Audio: /audio|headset|headphone|earbud|speaker|airpod/i,
  Chargers: /charg|cable|adapter/i,
  Cases: /case|cover/i,
};
export function matchesBrand(
  p: { brand?: string; name: string },
  label: string,
) {
  if (label === "All") return true;
  const text = p.brand?.trim() || p.name;
  if (label === "Other Brands")
    return !["Apple", "Samsung", "Google"].some((k) => matchers[k].test(text));
  if (label === "Android") return !matchers.iPad.test(text);
  if (
    ["Apple", "Samsung", "Google", "Galaxy Tab", "iPad", "MacBook"].includes(
      label,
    )
  )
    return matchers[label].test(text);
  return matchers[label]?.test(text + " " + p.name) ?? false;
}
export function canManageShop(
  shop: { id?: string; shop_name?: string } | null,
  apps: { application_type?: string; status?: string }[],
) {
  return Boolean(
    shop?.id &&
    shop.shop_name?.trim() &&
    apps.some(
      (a) =>
        ["vendor","repairer"].includes(a.application_type||"") &&
        a.status?.toLowerCase() === "approved",
    ),
  );
}
