import { Buffer } from "buffer";
import { currentAccount, read, save, onAccount } from "./device";

// Cache only display queries. Auth, payments, calls, media, chat encryption,
// permission checks, and all mutations must always reach the server.
const tables = new Set(
  "user_settings email_choices profiles shop_profiles service_offers repairer_profiles repair_reviews repair_requests tutorials tutorial_progress comments posts_feed products orders order_items follows saved_posts notifications cart_items fixora_watches best_offers delivery_requests product_bids chat_call_history".split(
    " ",
  ),
);
const reports = new Set(
  "home_activity delivery_inbox trending_sellers watched_videos listing_stats business_metrics fixora_insights listing_signals fixora_post_activity".split(
    " ",
  ),
);
type Entry = {
  key: string;
  body: string;
  range: string | null;
  status: number;
};
const recent = new Map<string, string>();
let slots: string[] | undefined;
onAccount(() => {
  slots = undefined;
  recent.clear();
});
function keys() {
  return (slots ??= read<string[]>("read-index") || []);
}
function store(key: string, entry: Entry) {
  if (recent.get(key) === entry.body) return;
  const index = keys();
  const old = index.indexOf(key);
  const i =
    old >= 0
      ? old
      : index.length < 128
        ? index.length
        : Math.floor(Math.random() * 128);
  if (!save("response:" + i, entry)) return;
  recent.delete(index[i]);
  if (recent.size >= 16) recent.clear();
  recent.set(key, entry.body);
  if (old < 0) {
    index[i] = key;
    save("read-index", index);
  }
}
export const offlineFetch: typeof fetch = async (input, init) => {
  const uid = currentAccount();
  const url = String(input);
  if (!uid || !url.includes("/rest/v1/")) return fetch(input, init);
  const path = url.split("/rest/v1/")[1].split("?")[0];
  const method = init?.method || "GET";
  if (!(
    (method === "GET" && tables.has(path)) ||
    (method === "POST" &&
      path.startsWith("rpc/") &&
      (reports.has(path.slice(4)) ||
        (path === "rpc/course_library" && init.body === "{}") ||
        (path === "rpc/product_interest" &&
          init.body === JSON.stringify({ op: "stats" }))))
  ))
    return fetch(input, init);
  const headers = new Headers(init?.headers);
  let owner;
  try {
    owner = JSON.parse(
      Buffer.from(
        headers.get("authorization")!.split(".")[1],
        "base64",
      ).toString(),
    ).sub;
  } catch {}
  if (owner !== uid) return fetch(input, init);
  const key = JSON.stringify([
    url,
    init?.body,
    headers.get("accept"),
    headers.get("range"),
    headers.get("prefer"),
    headers.get("accept-profile"),
  ]);
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    if (currentAccount() !== uid || init?.signal?.aborted) throw error;
    const slot = keys().indexOf(key);
    const cached = slot < 0 ? undefined : read<Entry>("response:" + slot);
    if (cached?.key !== key) throw error;
    const h = new Headers({ "content-type": "application/json" });
    if (cached.range) h.set("content-range", cached.range);
    return new Response(cached.body, { status: cached.status, headers: h });
  }
  if ([401, 403, 404].includes(response.status) && uid === currentAccount()) {
    const index = keys(),
      i = index.indexOf(key);
    if (i >= 0) {
      index[i] = "";
      recent.delete(key);
      save("read-index", index);
    }
  }
  if (response.ok && response.status !== 204 && currentAccount() === uid) {
    try {
      const copy = response.clone();
      void copy
        .text()
        .then((body) => {
          if (body.length > 96000) return;
          setTimeout(() => {
            if (currentAccount() === uid)
              store(key, {
                body,
                key,
                range: response.headers.get("content-range"),
                status: response.status,
              });
          }, 80);
        })
        .catch(() => {});
    } catch {}
  }
  return response;
};
