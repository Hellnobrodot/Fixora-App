import { warmRows } from "./screenCache";
import { AppState, Image } from "react-native";
import { pinCovers, currentAccount, read, save } from "./device";
import { supabase } from "../supabase";
import { catalog } from "./catalog";
import {
  getMyProfileStats,
  cachedCounts,
  listMyCart,
  listMyProducts,
  productCache,
  listMyOrders,
  listRepairers,
  listSavedPosts,
  listMyConversations,
  listConversationMessages,
  getMyVendorDashboardData,
  getMySettings,
  getMyRepairerDashboardData,
  feedPage,
} from "./fixoraRepository";
import { threads } from "./chat";
import { loadProfileFromSupabase } from "./profileStore";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let busy = false;
export async function warm(uid: string) {
  if (
    !uid ||
    busy ||
    Date.now() - (read<number>("warm-time-v3") || 0) < 12 * 3600000
  )
    return;
  busy = true;
  const active = () =>
    currentAccount() === uid && AppState.currentState === "active";
  const put = (name: string, rows: any) => {
    if (rows) warmRows(uid, name, rows);
  };
  const feed = "public-feed-v2:" + uid;
  const jobs = [
    async () => {
      if (!cachedCounts()) await getMyProfileStats();
    },
    async () => put("shop:undefined", await listMyProducts()),
    async () => {
      await loadProfileFromSupabase();
    },
    async () => {
      if (!read<any[]>(feed)?.length) {
        const { rows } = await feedPage(0);
        if (active() && !read<any[]>(feed)?.length)
          save(
            feed,
            rows.filter((x) => x.visibility === "public"),
            uid,
          );
      }
    },
    async () => {
      const items = await catalog(true);
      put("offers:new", items.filter((x) => x.service).slice(0, 8));
    },
    async () => put("repairers", await listRepairers()),
    async () => {
      const rows = await listMyConversations();
      for (const r of rows.slice(0, 4)) {
        if (!active()) return;
        if (!threads.get(uid + r.id)?.length)
          await listConversationMessages(r.id, undefined, true);
      }
    },
    async () =>
      put(
        "activity-v2",
        (await supabase.rpc("home_activity", { bucket: null, skip_rows: 0 }))
          .data,
      ),
    async () =>
      put(
        "courses-v3",
        (
          await supabase
            .from("tutorials")
            .select(
              "id,author_id,title,price,kind,starts_at,cover_url,slug,duration_minutes,author:profiles!tutorials_author_id_fkey(full_name)",
            )
            .eq("is_published", true)
            .order("created_at", { ascending: false })
        ).data,
      ),
    ...[false, true].map(
      (work) => async () =>
        put(
          "repair-orders:" + (work ? "1" : "customer"),
          (
            await supabase
              .from("repair_requests")
              .select(
                "*,repair_reviews(rating,review),service_offers(low,high),customer:profiles!customer_id(username,full_name),provider:profiles!repairer_id(username,full_name)",
              )
              .order("created_at", { ascending: false })
              .eq(work ? "repairer_id" : "customer_id", uid)
          ).data,
        ),
    ),
    async () => {
      const { data } = await supabase.rpc("fixora_groups", { action: "list" });
      if (Array.isArray(data)) save("group-list", data, uid);
    },
    async () => {
      if (read("watch-list")) return;
      const { data } = await supabase
        .from("fixora_watches")
        .select(
          "product,service,p:products(id,name,image_urls,price,currency,auction_enabled,auction_ends_at,current_bid,stock_quantity,is_active),o:service_offers(id,title,image,low,high,starting)",
        )
        .order("created_at", { ascending: false });
      if (data && !read("watch-list")) save("watch-list", data, uid);
    },
    async () => put("Orders", await listMyOrders()),
    async () => put("cart", await listMyCart()),
    async () => {
      await getMySettings();
    },
    async () => {
      await supabase
        .from("email_choices")
        .select("updates,promotions")
        .eq("member", uid)
        .maybeSingle();
    },
    async () => {
      if (read<string[]>("menu-roles")?.includes("repairer"))
        save("dashboard", await getMyRepairerDashboardData(), uid);
    },
    async () => put("Posts", await listSavedPosts()),
    async () =>
      put("delivery-inbox", (await supabase.rpc("delivery_inbox")).data),

    async () => {
      if (!read<string[]>("menu-roles")?.length) return;
      const [facts, interest, products, offers] = await Promise.all([
        supabase.rpc("business_metrics"),
        supabase.rpc("product_interest", { op: "stats" }),
        supabase
          .from("products")
          .select(
            "id,name,image_urls,stock_quantity,is_active,price,currency,created_at",
          )
          .eq("seller_id", uid)
          .order("created_at", { ascending: false }),
        supabase.from("service_offers").select("*").eq("owner_id", uid),
      ]);
      if (offers.data) put("offers:mine", offers.data);
      if (facts.data && products.data && offers.data)
        put("business-data", [
          {
            ...facts.data,
            interest: interest.data,
            products: products.data,
            offers: offers.data,
          },
        ]);
    },
    async () => {
      if (
        read<string[]>("menu-roles")?.some(
          (role) => role === "vendor" || role === "repairer",
        )
      ) {
        const d = await getMyVendorDashboardData();
        put("products", d.products);

        put("vendor-orders", d.orders);
      }
    },
  ];
  try {
    const { data: options } = await supabase.rpc("brelap_cache_options");
    if (options?.["Background refresh"] === false) {
      save("warm-time-v3", Date.now(), uid);
      return;
    }
    let covers: Promise<void> | undefined;
    if (options?.["Preload covers"] !== false)
      jobs.splice(4, 0, async () => {
        const me = read<any>("ownRow");
        covers = pinCovers(
          uid,
          [
            me?.avatar_url,
            me?.cover_image || me?.cover_image_url,
            ...productCache.map(
              (p) => p.image_url || p.image || p.image_urls?.[0],
            ),
          ],
          active,
        ).catch(() => {
          failed++;
        });
      });
    let failed = 0;
    for (const job of jobs) {
      if (!active()) return;
      try {
        await job();
      } catch {
        failed++;
      }
      await delay(220);
    }
    if (!active()) return;
    await covers;
    if (!active()) return;
    // Retry incomplete warm-ups after 15 minutes, not on every connectivity check.
    save("warm-time-v3", Date.now() - (failed ? 11.75 * 3600000 : 0), uid);
    if (options?.["Preload covers"] === false) return;
    // Warm a few covers through Fresco. Never download unseen videos.
    const portraits = (read<any[]>("screen:" + uid + ":repairers") || []).map(
      (x) => x.profile?.avatar_url,
    );
    const urls = [
      ...new Set(
        portraits
          .slice(0, 3)
          .filter(
            (x) =>
              typeof x === "string" &&
              /^https:.*\.(png|jpe?g|webp)(\?|$)/i.test(x),
          ),
      ),
    ];
    const cached = await Image.queryCache(urls);
    for (const uri of urls) {
      if (!active()) return;
      if (!cached[uri]) await Image.prefetch(uri).catch(() => false);
    }
  } finally {
    busy = false;
  }
}
