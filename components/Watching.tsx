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
const pending = new Set<string>();
function emit() {
  revision++;
  listeners.forEach((f) => f());
}
async function sync(uid: string, force = false) {
  if (uid !== account) {
    account = uid;
    rows = [];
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
      "product,service,p:products(id,name,image_urls,price,currency,auction_enabled,auction_ends_at,current_bid,stock_quantity,is_active),o:service_offers(id,title,image,low,high)",
    )
    .order("created_at", { ascending: false });
  if (check !== version) return;
  loading = false;
  failed = !!error;
  if (!error) {
    rows = data || [];
    at = Date.now();
  }
  emit();
}
function useWatches(force = false) {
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
      const { data } = await supabase.rpc("listing_stats", {
        ids: ids.splice(0, 100),
      });
      if (data) {
        for (const row of data) stats.set(row.id, row);
        emit();
      }
    }
  }, 40);
}
export function WatchButton({
  product,
  service,
  owner,
}: {
  product?: string;
  service?: string;
  owner?: string;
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
  if (!id || (!product && own)) return null;
  const on = items.some((x) => x[field] === id),
    key = uid + field + id;
  async function toggle() {
    if (!uid) return router.push("/sign-in");
    if (pending.has(key)) return;
    pending.add(key);
    emit();
    try {
      const table = supabase.from("fixora_watches");
      const { error } = on
        ? await table.delete().eq(field, id!)
        : await table.insert(product ? { product } : { service: id! });
      if (error && error.code !== "23505") throw error;
      if (account === uid) {
        loading = false;
        await sync(uid, true);
        if (product) requestStats(product);
      }
    } catch {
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
          backgroundColor: "#f4f4f6",
          borderRadius: 22,
        }}
      >
        <Ionicons
          name={on ? "heart" : "heart-outline"}
          color={on ? "#d31844" : "#18191b"}
          size={19}
        />
        {product && (
          <Text style={{ fontFamily: "JakartaBold", fontSize: 12 }}>
            {stat?.likes ?? (on ? 1 : 0)}
          </Text>
        )}
      </Pressable>
      {stat &&
        [
          [stat.discount, "Price drop", "#08744e"],
          [stat.scarce, "Almost gone", "#b63916"],
          [
            stat.fresh && !stat.discount && !stat.scarce,
            "Newly listed",
            "#222",
          ],
        ].map(([yes, label, color]) =>
          yes ? (
            <Text
              key={String(label)}
              style={{
                overflow: "hidden",
                borderRadius: 12,
                paddingHorizontal: 9,
                paddingVertical: 5,
                color: "white",
                fontFamily: "JakartaBold",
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
  const matches = items.filter(
    (x) =>
      filter === "All" ||
      (filter === "Services"
        ? x.service
        : filter === "Auctions"
          ? x.p?.auction_enabled
          : x.product),
  );
  return (
    <Page title="Watched items">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {["All", "Products", "Services", "Auctions"].map((k) => (
          <Pressable
            key={k}
            onPress={() => pick(k)}
            style={{
              paddingHorizontal: 11,
              paddingVertical: 10,
              borderRadius: 24,
              backgroundColor: k === filter ? "#16181d" : "#eef1f6",
            }}
          >
            <Text
              style={{
                fontFamily: "JakartaBold",
                color: k === filter ? "white" : colors.ink,
                fontSize: 13,
              }}
            >
              {k}
            </Text>
          </Pressable>
        ))}
      </View>
      {!uid ? (
        <Pressable onPress={() => router.push("/sign-in")}>
          <Text>Sign in to watch items</Text>
        </Pressable>
      ) : failed ? (
        <Pressable onPress={() => void sync(uid, true)}>
          <Text>Couldn’t load items. Tap to retry.</Text>
        </Pressable>
      ) : !matches.length ? (
        loading ? (
          <ActivityIndicator />
        ) : (
          <View style={{ alignItems: "center", gap: 10 }}>
            <Scene name="saved" />
            <Text style={{ fontFamily: "JakartaBold", fontSize: 17 }}>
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
                {image ? (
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
                    style={{ fontFamily: "JakartaBold", fontSize: 16 }}
                    numberOfLines={2}
                  >
                    {p?.name || o?.title || "Listing unavailable"}
                  </Text>
                  <Text style={{ fontFamily: "JakartaSemi", fontSize: 14 }}>
                    {!available
                      ? "Unavailable"
                      : o
                        ? o.low
                          ? "From GH₵" + o.low
                          : "Request a quote"
                        : p.stock_quantity === 0
                          ? "Sold out"
                          : p.currency + " " + (p.current_bid || p.price)}
                  </Text>
                  {p?.auction_enabled && (
                    <Text
                      style={{ fontFamily: "JakartaSemi", color: "#145cb9" }}
                    >
                      {Date.parse(p.auction_ends_at) > Date.now()
                        ? "Ends " + new Date(p.auction_ends_at).toLocaleString()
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
      )}
    </Page>
  );
}
