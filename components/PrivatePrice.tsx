import { CardBackdrop } from "./CardBackdrop";
import { useCallback, useState } from "react";
import { View, Text, TextInput, Alert } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { supabase } from "../supabase";
import { ui, Btn } from "./OrderKit";
export function PrivatePrice({
  product: p,
  uid,
  ready,
  children,
}: {
  product: any;
  uid?: string;
  ready: boolean;
  children: React.ReactNode;
}) {
  const own = uid === p.seller_id,
    [result, set] = useState<any>(),
    [ticket, edit] = useState(""),
    [price, input] = useState(""),
    [busy, wait] = useState(false),
    [rev, refresh] = useState(0),
    router = useRouter();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (uid)
        supabase
          .rpc("product_interest", {
            op: own ? "stats" : "view",
            listing: p.id,
          })
          .then(({ data }) => {
            if (active && data)
              set(own ? data.find((x: any) => x.id === p.id) : data);
          });
      return () => {
        active = false;
      };
    }, [uid, p.id, own, rev]),
  );
  async function submit() {
    if (busy) return;
    if (
      own &&
      (!/^\d+(\.\d{1,2})?$/.test(price) || +price <= 0 || +price >= +p.price)
    )
      return Alert.alert("Enter a price below the listing price");
    if (!own && !ready) return router.push("/profile/payments");
    wait(true);
    try {
      const { data, error } = await supabase.rpc("product_interest", {
        op: own ? "send" : "accept",
        listing: p.id,
        ticket: ticket || null,
        price_input: own ? Number(price) : result.amount,
      });
      if (error || (!own && !data?.order))
        return Alert.alert(
          "Offer unavailable",
          error?.message || "Refresh the listing to check availability.",
        );
      edit("");
      refresh((v) => v + 1);
      if (own)
        Alert.alert(
          "Private offer sent",
          "The shopper has seven days to accept.",
        );
      else {
        set(null);
        router.push("/profile/orders");
      }
    } finally {
      wait(false);
    }
  }
  if (!result || !uid) return children;
  if (!own)
    return result.amount ? (
      <View style={{ gap: 7 }}>
        <Text style={{ textDecorationLine: "line-through", color: "#757575" }}>
          {p.currency} {p.price}
        </Text>
        <Text style={ui.accent}>New offer from seller</Text>
        <Text style={[ui.title, { color: "#c52043" }]}>
          {p.currency} {result.amount}
        </Text>
        <Text style={ui.meta}>
          Expires {new Date(result.expires).toLocaleString()}
        </Text>
        <Btn
          disabled={busy}
          label={
            ready
              ? "Accept offer and continue to payment"
              : "Add payment method"
          }
          onPress={submit}
        />
      </View>
    ) : (
      children
    );
  return (
    <>
      {children}
      <Text style={ui.meta}>
        {result.views} views · {result.visitors} visitors · {result.likes} likes
      </Text>
      {result.leads?.map((v: any) => (
        <View key={v.id} style={[ui.card, { marginTop: 8 }]}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
          <Text style={ui.accent}>A shopper returned · {v.visits} views</Text>
          {v.price ? (
            <Text style={ui.meta}>
              Offer sent · {p.currency} {v.price}
            </Text>
          ) : ticket === v.id ? (
            <>
              <View style={ui.wrap}>
                {[5, 10, 15].map((n) => (
                  <Btn
                    key={n}
                    light
                    label={n + "% off"}
                    onPress={() => input((p.price * (1 - n / 100)).toFixed(2))}
                  />
                ))}
              </View>
              <TextInput
                keyboardType="decimal-pad"
                style={ui.field}
                placeholder={p.currency + " offer price"}
                value={price}
                onChangeText={input}
              />
              <Btn
                label="Send private offer"
                disabled={busy}
                onPress={submit}
              />
            </>
          ) : (
            <Btn
              light
              label="Offer a discount"
              onPress={() => {
                edit(v.id);
                input("");
              }}
            />
          )}
        </View>
      ))}
    </>
  );
}
