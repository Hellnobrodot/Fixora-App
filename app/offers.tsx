import {useCachedRows} from "../data/screenCache";
import { useState, useCallback } from "react";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { View, Text, Alert } from "react-native";
import { Page } from "../components/OrderKit";
import { Pressable } from "../components/TouchFeedback";
import { Image } from "../components/DeviceImage";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
export default function Offers() {
  const params = useLocalSearchParams();
  const [tab, tabSet] = useState(params.tab === "Sent" ? "Sent" : "Received");
  const uid = useAuth().session?.user.id,
    router = useRouter();
  const [rows, set] = useCachedRows<any>("bids-and-offers"),
    [busy, wait] = useState(false),
    [note, status] = useState("Loading…");
  const load = useCallback(() => {
    if (!uid) return;
    let active = true;
    async function refresh() {
      const [offers, bids] = await Promise.all([
        supabase
          .from("best_offers")
          .select("*,products(name,image_urls,currency)")
          .or("buyer.eq." + uid + ",seller.eq." + uid)
          .order("created_at", { ascending: false }),
        supabase
          .from("product_bids")
          .select("*,products(name,image_urls,currency)")
          .eq("bidder_id", uid!)
          .order("created_at", { ascending: false }),
      ]);
      if (active) {
        if(!offers.error && !bids.error)set([...(offers.data || []), ...(bids.data || [])]);
        status(
          offers.error || bids.error
            ? "Some activity could not load."
            : "No activity here yet.",
        );
      }
    }
    void refresh();
    return () => {
      active = false;
    };
  }, [uid]);
  useFocusEffect(load);
  async function decide(id: string, approve: boolean) {
    wait(true);
    try {
      const { error } = await supabase.rpc("decide_offer", {
        offer_key: id,
        approve,
      });
      if (error) return Alert.alert("Offer unavailable", error.message);
      load();
    } finally {
      wait(false);
    }
  }
  return (
    <Page
      value={tab}
      set={tabSet}
      title="Bids & offers"
      items={["Received", "Sent", "Bids"]}
    >
      {(tab) => {
        const list = rows.filter((x) =>
          tab === "Received"
            ? x.seller === uid
            : tab === "Sent"
              ? x.buyer === uid
              : !!x.bidder_id,
        );
        return list.length ? (
          list.map((x) => (
            <View
              key={x.id}
              style={{
                paddingVertical: 16,
                borderBottomWidth: 1,
                borderColor: "#eee",
                gap: 12,
              }}
            >
              <Pressable
                onPress={() =>
                  router.push(
                    (x.purchase
                      ? x.seller === uid
                        ? "/vendor-orders"
                        : "/profile/orders"
                      : "/product/" + (x.product || x.product_id)) as never,
                  )
                }
                style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
              >
                {x.products?.image_urls?.[0] && (
                  <Image
                    source={{ uri: x.products.image_urls[0] }}
                    style={{ width: 72, height: 76, borderRadius: 12 }}
                  />
                )}
                <View style={{ flex: 1, gap: 5 }}>
                  <Text numberOfLines={2}>
                    {x.products?.name || "Listing unavailable"}
                  </Text>
                  <Text style={{ fontFamily: "JakartaSemi" }}>
                    {x.products?.currency} {x.amount}
                  </Text>
                  <Text style={{ textTransform: "capitalize" }}>
                    {x.state || "Bid placed"}
                  </Text>
                </View>
              </Pressable>
              {x.seller === uid && x.state === "pending" && (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {["Decline", "Accept"].map((label, i) => (
                    <Pressable
                      disabled={busy}
                      key={label}
                      onPress={() =>
                        Alert.alert(
                          label + " offer?",
                          x.products?.name + " · " + x.amount,
                          [
                            { text: "Cancel" },
                            { text: label, onPress: () => decide(x.id, !!i) },
                          ],
                        )
                      }
                      style={{
                        flex: 1,
                        padding: 13,
                        borderRadius: 22,
                        backgroundColor: i ? "#111" : "#eee",
                      }}
                    >
                      <Text
                        style={{
                          textAlign: "center",
                          color: i ? "white" : "black",
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ))
        ) : (
          <Text style={{ textAlign: "center", paddingVertical: 60 }}>
            {note}
          </Text>
        );
      }}
    </Page>
  );
}
