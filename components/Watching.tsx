import {read,save} from "../data/device"
import { Art, cost } from "./ServiceArt";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useSyncExternalStore, useState } from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { FilledIcon } from "./FilledIcon";
import { Image } from "./DeviceImage";
import { colors } from "../constants/theme";
import { Scene } from "./Scene";
import { Page } from "./OrderKit";

type Watch = { product: string | null; service: string | null; p: any; o: any };
const listeners = new Set<() => void>();
function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
let account = "",
  rows: Watch[] = [],
  at = 0,
  version = 0,
  loading = false,
  failed = false,
  revision = 0;
const pending = new Map<string, boolean>();
function emit() {
  revision++;
  listeners.forEach((f) => f());
}
async function sync(uid: string, force = false) {
  if (uid !== account) {
    account = uid;
    rows = uid?read<Watch[]>("watch-list")||[]:[];
    at = 0;
    version++;
    loading = false;
    failed = false;
    emit();
  }
  if (!uid || loading || (!force && Date.now() - at < 30000)) return;
  const check = ++version;
  loading = true;
  emit();
  const { data, error } = await supabase
    .from("fixora_watches")
    .select(
      "product,service,p:products(id,name,image_urls,price,currency,auction_enabled,auction_ends_at,current_bid,stock_quantity,is_active),o:service_offers(id,title,image,low,high,starting)",
    )
    .order("created_at", { ascending: false });
  if (check !== version) return;
  loading = false;
  failed = !!error;
  if (!error) {
    rows = data || [];save("watch-list",rows,uid)
    at = Date.now();
  }
  emit();
}
export function useWatches(force = false) {
  const uid = useAuth().session?.user.id || "";
  useSyncExternalStore(subscribe, () => revision);
  useFocusEffect(
    useCallback(() => {
      void sync(uid, force);
    }, [uid, force]),
  );
  return { uid, items: uid === account ? rows : [] };
}
type Stat = {
  id: string;
  likes: number;
  hot: boolean;
  ending: boolean;
  competitive: boolean;
  last_unit: boolean;
  discount: boolean;
  scarce: boolean;
  fresh: boolean;
};
const stats = new Map<string, Stat>();
const queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
function requestStats(id: string) {
  queue.add(id);
  if (timer) return;
  timer = setTimeout(async () => {
    timer = undefined;
    const ids = Array.from(queue);
    queue.clear();
    while (ids.length) {
      const batch = ids.splice(0, 100);
      const [{ data }, counts] = await Promise.all([
        supabase.rpc("listing_signals", { ids: batch }),
        supabase.rpc("listing_stats", { ids: batch }),
      ]);
      if (data) {
        for (const row of data)
          stats.set(row.id, {
            ...row,
            likes: Number(
              counts.data?.find((x: any) => x.id === row.id)?.likes ??
                stats.get(row.id)?.likes ??
                0,
            ),
          });
        emit();
      }
    }
  }, 40);
}
export function WatchButton({
  product,
  service,
  owner,
  mode = "all",
}: {
  product?: string;
  service?: string;
  owner?: string;
  mode?: "all" | "heart" | "tags";
}) {
  const { uid, items } = useWatches();
  const router = useRouter(),
    field = product ? "product" : "service",
    id = product || service;
  useFocusEffect(
    useCallback(() => {
      if (product) requestStats(product);
    }, [product]),
  );
  const stat = product ? stats.get(product) : undefined;
  const own = !!uid && owner === uid;
  if (!id || (own && !product)) return null;
  const key = uid + field + id,
    stored = items.some((x) => x[field] === id),
    on = pending.get(key) ?? stored;
  async function toggle() {
    if (!uid) return router.push("/sign-in");
    if (pending.has(key)) return;
    pending.set(key, !on);
    const delta = on ? -1 : 1;
    if (stat) stat.likes = Math.max(0, stat.likes + delta);
    emit();
    try {
      const table = supabase.from("fixora_watches");
      const { error } = on
        ? await table.delete().eq(field, id!)
        : await table.insert(product ? { product } : { service: id! });
      if (error && error.code !== "23505") throw error;
      if (account === uid) {
        loading = false;
        rows = on
          ? rows.filter((x) => x[field] !== id)
          : [
              ...rows,
              {
                product: product || null,
                service: service || null,
                p: null,
                o: null,
              },
            ];
        void sync(uid, true);
        if (product) requestStats(product);
      }
    } catch {
      if (stat) stat.likes = Math.max(0, stat.likes - delta);
      if (product) requestStats(product);
      Alert.alert(
        "Couldn’t update watched items",
        "Check your connection and make sure the listing is still available.",
      );
    } finally {
      pending.delete(key);
      emit();
    }
  }
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 5,
        marginTop: 4,
      }}
    >
      {mode !== "tags" && (!own || mode === "heart") && (
        <Pressable
          disabled={own || pending.has(key)}
          accessibilityLabel={
            own
              ? "Likes"
              : on
                ? "Remove from watched items"
                : "Add to watched items"
          }
          accessibilityRole="button"
          accessibilityState={{ selected: on }}
          onPress={(e) => {
            e.stopPropagation();
            void toggle();
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            minHeight: 38,
            paddingHorizontal: 10,
            backgroundColor: mode === "heart" ? "#ffffffed" : "#f4f4f6",
            borderRadius: 22,
          }}
        >
          <Ionicons
            name={on ? "heart" : "heart-outline"}
            color={on ? "#d31844" : "#18191b"}
            size={mode === "heart" ? 22 : 19}
          />
          {mode === "heart" && (
            <Text style={{ fontFamily: "JakartaSemi" }}>
              {stat?.likes ?? Number(on)}
            </Text>
          )}
        </Pressable>
      )}
      {mode !== "heart" &&
        stat &&
        [
          [stat.hot, "Hot listing 🔥", "#c92b38"],
          [stat.ending, "Ending soon", "#bd4410"],
          [stat.discount, "Price drop", "#08744e"],
          [stat.last_unit, "Last one", "#b63916"],
          [stat.scarce && !stat.last_unit, "Almost gone", "#b63916"],
          [stat.competitive, "Popular auction", "#215cca"],
          [stat.fresh, "Newly listed", "#d12639"],
        ]
          .filter((item) => item[0])
          .slice(0, 2)
          .map(([yes, label, color]) =>
            yes ? (
              <Text
                key={String(label)}
                style={{
                  overflow: "hidden",
                  borderRadius: 12,
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                  color: "white",
                  fontFamily: "JakartaSemi",
                  fontSize: 10,
                  backgroundColor: String(color),
                }}
              >
                {String(label)}
              </Text>
            ) : null,
          )}
    </View>
  );
}
export function Watched() {
  const { uid, items } = useWatches(true),
    router = useRouter();
  const [filter, pick] = useState("All");
  return (
    <Page
      title="Watched items"
      items={["All", "Products", "Services", "Auctions"]}
      value={filter}
      set={pick}
    >
      {(filter) => {
        const matches = items.filter(
          (x) =>
            filter === "All" ||
            (filter === "Services"
              ? x.service
              : filter === "Auctions"
                ? x.p?.auction_enabled
                : x.product),
        );
        return !uid ? (
          <Pressable onPress={() => router.push("/sign-in")}>
            <Text>Sign in to watch items</Text>
          </Pressable>
        ) : failed && !items.length ? (
          <Pressable onPress={() => void sync(uid, true)}>
            <Text>Couldn’t load items. Tap to retry.</Text>
          </Pressable>
        ) : !matches.length ? (
          loading ? (
            <ActivityIndicator />
          ) : (
            <View style={{ alignItems: "center", gap: 10 }}>
              <Scene name="saved" />
              <Text style={{ fontFamily: "JakartaSemi", fontSize: 17 }}>
                Nothing here yet
              </Text>
              <Text style={{ fontFamily: "JakartaSemi", fontSize: 14 }}>
                Tap the heart on a product or service.
              </Text>
            </View>
          )
        ) : (
          matches.map(({ p, o, product, service }) => {
            const image = p?.image_urls?.[0] || o?.image,
              available = o || p?.is_active;
            return (
              <View
                key={product || service}
                style={{
                  flexDirection: "row",
                  gap: 15,
                  backgroundColor: "white",
                  padding: 12,
                  borderRadius: 16,
                }}
              >
                <Pressable
                  disabled={!available}
                  onPress={() =>
                    router.push(
                      (product
                        ? "/product/" + product
                        : "/services-manage?id=" + service) as never,
                    )
                  }
                  style={{ flexDirection: "row", gap: 12, flex: 1 }}
                >
                  {o ? (
                    <Art title={o.title} image={o.image} />
                  ) : image ? (
                    <Image
                      source={{ uri: image }}
                      style={{ width: 84, height: 99, borderRadius: 12 }}
                      resizeMode="contain"
                    />
                  ) : (
                    <FilledIcon
                      name={service ? "construct" : "cube"}
                      size={34}
                      color={colors.blue}
                    />
                  )}
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text
                      style={{ fontFamily: "JakartaSemi", fontSize: 16 }}
                      numberOfLines={2}
                    >
                      {p?.name || o?.title || "Listing unavailable"}
                    </Text>
                    <Text style={{ fontFamily: "JakartaSemi", fontSize: 14 }}>
                      {!available
                        ? "Unavailable"
                        : o
                          ? cost(o)
                          : p.stock_quantity === 0
                            ? "Sold out"
                            : p.currency + " " + (p.current_bid || p.price)}
                    </Text>
                    {p?.auction_enabled && (
                      <Text
                        style={{ fontFamily: "JakartaSemi", color: "#145cb9" }}
                      >
                        {Date.parse(p.auction_ends_at) > Date.now()
                          ? "Ends " +
                            new Date(p.auction_ends_at).toLocaleString()
                          : "Ended"}
                      </Text>
                    )}
                    <WatchButton
                      product={product || undefined}
                      service={service || undefined}
                    />
                  </View>
                </Pressable>
              </View>
            );
          })
        );
      }}
    </Page>
  );
}
