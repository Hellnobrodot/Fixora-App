import { Btn, CopyId, Help, useSwipe } from "../../components/OrderKit";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  Text,
  View,
  ScrollView,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import A, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useCachedRows } from "../../data/screenCache";
import { listMyOrders } from "../../data/fixoraRepository";
import { orderGroup, orderStage } from "../../data/orderStage";
import {
  ProductThumb,
  labels,
  Progress,
  useParcels,
} from "../../components/DeliveryHub";
import { Scene } from "../../components/Scene";

import { IconButton } from "../../components/IconButton";
import { colors } from "../../constants/theme";

type Order = {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  total: number;
  currency: string;
  delivery_address?: string;
  order_items: { product_name: string; quantity: number; unit_price: number }[];
};
export default function Orders() {
  const router = useRouter(),
    { purchase } = useLocalSearchParams<{ purchase?: string }>();
  const [orders, setOrders, cached, owner] = useCachedRows<Order>("Orders");
  const { rows: packages, failed } = useParcels();
  const [loading, load] = useState(!cached),
    [error, fail] = useState(false),
    [group, select] = useState("All");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listMyOrders()
        .then((rows) => {
          if (active) {
            setOrders(rows as Order[]);
            fail(false);
          }
        })
        .catch(() => {
          if (active) fail(true);
        })
        .finally(() => {
          if (active) load(false);
        });
      return () => {
        active = false;
      };
    }, [owner, setOrders]),
  );
  const swipe = useSwipe(
    ["All", "In progress", "Delivered", "Closed"],
    group,
    select,
  );
  const list = orders
    .map((o) => {
      const parcels = packages.filter(
        (x) => x.order_id === o.id && x.role === "buyer",
      );
      const stage = orderStage(o.status, parcels);
      return { o, stage, parcels, bucket: orderGroup(stage) };
    })
    .filter((x) =>
      purchase ? x.o.id === purchase : group === "All" || x.bucket === group,
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f6fa" }}>
      <View style={[s.row, { padding: 14, justifyContent: "space-between" }]}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={[s.title, { fontSize: 19 }]}>
          {purchase ? "Order details" : "My orders"}
        </Text>
        <IconButton
          name="cube-outline"
          onPress={() => router.push("/delivery")}
        />
      </View>
      {!purchase && (
        <View style={{ paddingHorizontal: 17, paddingBottom: 12 }}>
          <Btn
            label="Repair orders →"
            light
            onPress={() => router.push("/repair-orders" as never)}
          />
        </View>
      )}
      {!purchase && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            paddingHorizontal: 18,
            paddingBottom: 14,
            gap: 8,
          }}
        >
          {["All", "In progress", "Delivered", "Closed"].map((k) => (
            <Pressable
              key={k}
              onPress={() => select(k)}
              style={{
                paddingHorizontal: 17,
                paddingVertical: 11,
                borderRadius: 30,
                backgroundColor: k === group ? "#10213c" : "white",
              }}
            >
              <Text
                style={{
                  fontFamily: "JakartaBold",
                  color: k === group ? "white" : "#455471",
                  fontSize: 13,
                }}
              >
                {k}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={{ flex: 1 }} {...(purchase ? {} : swipe)}>
        <ScrollView
          key={group}
          contentContainerStyle={{
            paddingHorizontal: 17,
            paddingBottom: 50,
            gap: 14,
          }}
        >
          {loading && <ActivityIndicator />}
          {(error || failed) && (
            <Text style={s.meta}>
              Couldn’t refresh all details. Showing saved information.
            </Text>
          )}
          {!loading && !list.length && (
            <View style={{ alignItems: "center", paddingTop: 36, gap: 16 }}>
              <Scene name="orders" width={208} />
              <Text style={s.title}>
                {purchase
                  ? "Order unavailable"
                  : group === "All"
                    ? "No orders yet"
                    : "No orders in this view"}
              </Text>
              <Pressable onPress={() => router.push("/shop")}>
                <Text style={{ color: colors.blue, fontFamily: "JakartaBold" }}>
                  Explore the shop
                </Text>
              </Pressable>
            </View>
          )}
          {list.map(({ o, stage, parcels, bucket }, i) => {
            const money = (n: number) =>
              new Intl.NumberFormat("en-GH", {
                style: "currency",
                currency: o.currency || "GHS",
              }).format(n);
            const items = o.order_items || [],
              images = parcels.flatMap((p) => p.items || []),
              tint =
                bucket === "Delivered"
                  ? "#087954"
                  : bucket === "Closed"
                    ? "#76535c"
                    : colors.blue;
            return (
              <A.View
                key={o.id}
                layout={LinearTransition.duration(180)}
                entering={FadeInDown.duration(220).delay(Math.min(4, i) * 40)}
                style={s.card}
              >
                <Pressable
                  disabled={!!purchase}
                  onPress={() =>
                    router.push(("/profile/orders?purchase=" + o.id) as never)
                  }
                  style={{ gap: 15 }}
                >
                  <View style={[s.row, { justifyContent: "space-between" }]}>
                    <View style={{ gap: 3, flex: 1 }}>
                      <Text style={[s.title, { color: tint }]}>
                        {labels[stage] || stage.replace(/_/g, " ")}
                      </Text>
                      <CopyId value={o.order_number || o.id} />
                    </View>
                    {!purchase && (
                      <Ionicons
                        name="chevron-forward"
                        size={21}
                        color="#798399"
                      />
                    )}
                  </View>
                  {items
                    .slice(0, purchase ? items.length : 2)
                    .map((item, j) => (
                      <View key={j} style={s.row}>
                        <ProductThumb
                          size={74}
                          uri={
                            images.find((x) => x.name === item.product_name)
                              ?.image
                          }
                        />
                        <View style={{ flex: 1, gap: 5 }}>
                          <Text style={s.title} numberOfLines={2}>
                            {item.product_name}
                          </Text>
                          <Text style={s.meta}>
                            {item.quantity} × {money(item.unit_price)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  {!purchase && items.length > 2 && (
                    <Text style={s.meta}>+ {items.length - 2} more items</Text>
                  )}
                  <View
                    style={[
                      s.row,
                      {
                        borderTopWidth: 1,
                        borderColor: "#edf1f6",
                        paddingTop: 14,
                        justifyContent: "space-between",
                      },
                    ]}
                  >
                    <View>
                      <Text style={s.meta}>Order placed</Text>
                      <Text style={s.title}>
                        {new Date(o.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </Text>
                    </View>
                    <Text style={[s.title, { fontSize: 18 }]}>
                      {money(o.total)}
                    </Text>
                  </View>
                </Pressable>
                {!!purchase && (
                  <>
                    <Text style={s.title}>Delivery address</Text>
                    <Text selectable style={s.meta}>
                      {o.delivery_address || "No address provided"}
                    </Text>
                    {parcels.map((p) => (
                      <View
                        key={p.id}
                        style={{
                          gap: 9,
                          padding: 14,
                          borderRadius: 19,
                          backgroundColor: "#f4f7fc",
                        }}
                      >
                        <Text style={s.title}>
                          {p.shop} · {labels[p.status]}
                        </Text>
                        <CopyId value={p.code} />
                        <Progress stage={p.status} />
                        <Pressable
                          style={s.link}
                          onPress={() =>
                            router.push(
                              ("/parcel?id=" +
                                p.order_id +
                                "&parcel=" +
                                p.id) as never,
                            )
                          }
                        >
                          <Ionicons
                            name="map-outline"
                            size={18}
                            color="white"
                          />
                          <Text style={{ ...s.title, color: "white" }}>
                            {p.status === "arrived"
                              ? "Review and confirm delivery"
                              : p.status === "delivered"
                                ? "View delivery history"
                                : "Track package"}
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                    {!parcels.length && (
                      <Text style={s.meta}>
                        Tracking will appear here when a parcel is available.
                      </Text>
                    )}
                    <Help id={o.id} />
                  </>
                )}
              </A.View>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  card: {
    padding: 17,
    backgroundColor: "white",
    borderRadius: 24,
    gap: 15,
    boxShadow: "0 4px 16px #1c365908",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: "#10213c", fontFamily: "JakartaBold", fontSize: 15 },
  meta: { color: "#60708a", fontFamily: "Jakarta", fontSize: 13 },
  link: {
    backgroundColor: colors.blue,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 17,
    marginTop: 6,
  },
});
