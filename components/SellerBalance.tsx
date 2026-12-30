import {Link} from "expo-router";
import {read,save as saveSnapshot,currentAccount} from "../data/device"
import {Image} from "./DeviceImage"
import { useEffect, useState } from "react";
import { View, Text,  Pressable, StyleSheet } from "react-native";
import A, { FadeInDown } from "react-native-reanimated";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { markets, registrationCountry } from "../data/paymentPreference";
import { Wash } from "./WalletArt";
import { Scene } from "./Scene";
type Entry = {
  id: string;
  date: string;
  currency: string;
  kind: "sale" | "refund" | "payout";
  amount: number;
  buyer?: string;
  items?: { name: string; quantity: number; image?: string }[];
};
type Statement = { balances: Record<string, number>; history: Entry[] };
function money(amount: number, code: string) {
  return (
    (code === "GHS" ? "GH₵" : code === "NGN" ? "₦" : code) +
    " " +
    Number(amount).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}
export function SellerBalance({ shop }: { shop: string }) {
  const { session } = useAuth(),
    meta = session?.user.user_metadata;
  const [statement, set] = useState<Statement|undefined>(()=>read<Statement>("shop-statement")),
    [failed, fail] = useState(false),
    [reload, retry] = useState(0),
    [payouts, select] = useState(false);
  const [tests,setTests]=useState<any[]>([]);
  const currency =
    markets[registrationCountry(meta?.country || meta?.country_code || "")]
      ?.currency || "GHS";
  useEffect(() => {
    let active = true;
    fail(false);
    async function load() {
      const { data, error } = await supabase.rpc("my_shop_statement");
      if (!active) return;
      if (error || !data) fail(true);
      else {saveSnapshot("shop-statement",data,session?.user.id);set(data)}
    }
    void load();
    void supabase.rpc("fixora_parcels").then(({data})=>{if(active)setTests((data||[]).filter((x:any)=>x.payment==="test"))});
    return () => {
      active = false;
    };
  }, [session?.user.id, reload]);
  const history =
    statement?.history.filter((e) => (e.kind === "payout") === payouts) || [];
  return (
    <A.View entering={FadeInDown.duration(210)} style={{ gap: 16 }}>
      {tests.map(x=><Link key={x.id} href={("/parcel?id="+x.order_id) as never} style={{backgroundColor:"#e6efff",padding:16,borderRadius:16,fontFamily:"JakartaBold",color:"#154893",lineHeight:22}}>Test balance · {money(x.total,x.currency)}{"\n"}{x.number} · Simulated payment, no payout →</Link>)}
      <View style={s.card}>
        <Wash dark />
        <Text style={s.white}>Shop balance</Text>
        {failed&&statement&&<Text style={s.white}>Last synced balance · Offline</Text>}
        {failed&&!statement ? (
          <Pressable onPress={() => retry((n) => n + 1)}>
            <Text style={s.white}>Balance unavailable · Retry</Text>
          </Pressable>
        ) : statement ? (
          Object.entries(
            Object.keys(statement.balances).length
              ? statement.balances
              : { [currency]: 0 },
          ).map(([code, n]) => (
            <Text
              key={code}
              style={[s.white, { fontSize: 28, fontWeight: "700" }]}
            >
              {money(n, code)}
            </Text>
          ))
        ) : (
          <Text style={s.white}>Checking balance…</Text>
        )}
        <View style={s.row}>
          <Text
            numberOfLines={1}
            style={[s.white, { flex: 1, fontWeight: "600" }]}
          >
            {meta?.full_name || shop}
          </Text>
          <Text style={[s.white, { fontWeight: "800" }]}>Brelap</Text>
        </View>
      </View>
      <Text style={s.muted}>
        Confirmed sales less refunds and payouts. Pending orders are excluded.
      </Text>
      <View style={s.row}>
        {["Payments received", "Payout history"].map((label, i) => (
          <Pressable
            key={label}
            onPress={() => select(!!i)}
            style={{
              borderBottomWidth: 2,
              borderColor: payouts === !!i ? "#2468e4" : "transparent",
              paddingVertical: 9,
            }}
          >
            <Text
              style={{
                fontSize: 15,
                fontWeight: "600",
                color: payouts === !!i ? "#2468e4" : "#737982",
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {!failed && statement && !history.length && (
        <View style={{ alignItems: "center", gap: 6 }}>
          <Scene name={payouts ? "orders" : "shop"} width={154} />
          <Text style={{ fontSize: 16, fontWeight: "600" }}>
            {payouts ? "No payouts yet" : "No payments received yet"}
          </Text>
          <Text style={s.muted}>
            {payouts
              ? "Completed transfers will appear here."
              : "Your first confirmed sale will appear here."}
          </Text>
        </View>
      )}
      {history.map((e) => (
        <A.View
          entering={FadeInDown.duration(160)}
          key={e.id}
          style={{
            padding: 15,
            borderRadius: 18,
            backgroundColor: "#f5f7fb",
            gap: 9,
          }}
        >
          <View style={s.row}>
            <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700" }}>
              {e.kind === "sale"
                ? e.buyer || "Buyer"
                : e.kind === "refund"
                  ? "Refund"
                  : "Payout"}
            </Text>
            <Text
              style={{
                fontWeight: "700",
                color: e.kind === "sale" ? "#087b57" : "#333",
              }}
            >
              {e.kind === "sale" ? "+" : "−"}
              {money(e.amount, e.currency)}
            </Text>
          </View>
          {e.items?.map((item, i) => (
            <View key={i} style={s.row}>
              {!!item.image && (
                <Image
                  source={{ uri: item.image }}
                  style={{ width: 48, height: 48, borderRadius: 9 }}
                  resizeMode="contain"
                />
              )}
              <Text style={{ flex: 1 }}>
                {item.quantity} × {item.name}
              </Text>
            </View>
          ))}
          <Text style={s.muted}>{new Date(e.date).toLocaleString()}</Text>
        </A.View>
      ))}
    </A.View>
  );
}
const s = StyleSheet.create({
  card: {
    borderRadius: 20,
    padding: 20,
    overflow: "hidden",
    justifyContent: "space-between",
    minHeight: 182,
    gap: 14,
  },
  white: { color: "white", fontSize: 15 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  muted: { color: "#646d7b", fontSize: 13, lineHeight: 19 },
});
