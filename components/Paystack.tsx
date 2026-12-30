import { CardBackdrop } from "./CardBackdrop";
import { useState, useEffect, useRef } from "react";
import { View, Text, StyleSheet, AppState, Linking, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { colors } from "../constants/theme";

async function payment(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("fixora-paystack", {
    body,
  });
  if (error || !data || data.error)
    throw Error(
      "Payment unavailable. Check your connection or contact Fixora support.",
    );
  return data;
}
export function Paystack({
  order,
  total,
  onPaid,
  caption,
  demo = false,
  live = false,
}: {
  order?: string;
  total?: number;
  onPaid?: () => void;
  caption?: string;
  demo?: boolean;
  live?: boolean;
}) {
  const uid = useAuth().session?.user.id;
  const key = "paystack-ref:" + uid + ":" + (order || "coins");
  const [coins, choose] = useState(10),
    [state, set] = useState<any>(),
    [config, configure] = useState<any>(),
    [message, note] = useState(""),
    [busy, lock] = useState(false);
  const working = useRef(false);
  const paid = order && state?.orders?.[order];
  const [pending, store] = useState("");
  useEffect(() => {
    if (!uid) return;
    let active = true;
    async function reload() {
      const ref = await AsyncStorage.getItem(key);
      if (!active) return;
      store(ref || "");
      if (ref) {
        try {
          const result = await payment({ action: "verify", ref });
          if (!active) return;
          if (result.paid) {
            if (!result.test || demo) onPaid?.();
            await AsyncStorage.removeItem(key);
            store("");
            note(
              result.test
                ? "Test payment verified. No real money moved."
                : "Payment verified.",
            );
          } else note("Waiting for payment confirmation.");
        } catch {
          if (active)
            note("Couldn’t confirm payment. Check again before retrying.");
        }
      }
      const { data } = await supabase.rpc("my_paystack_activity");
      if (active && data) set(data);
    }
    void payment({ action: "config" })
      .then((c) => {
        if (active) configure(c);
      })
      .catch(() => {
        if (active) configure({ enabled: false });
      });
    void reload();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void reload();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [uid, key]);
  async function start() {
    if (working.current) return;
    working.current = true;
    lock(true);
    note("");
    try {
      const p = await payment(
        order ? { action: "start", order } : { action: "start", coins },
      );
      if (p.paid) {
        if (!p.test || demo) onPaid?.();
        note("Already verified.");
        return;
      }
      if (
        !/^https:\/\/checkout\.paystack\.com\//.test(p.url) ||
        p.test !== config.testing ||
        p.amount !== Math.round(100 * (order ? Number(total) : coins))
      )
        throw Error("Checkout changed. Refresh and try again.");
      await AsyncStorage.setItem(key, p.ref);
      store(p.ref);
      await Linking.openURL(p.url);
    } catch (e: any) {
      note(e.message || "Checkout unavailable.");
    } finally {
      lock(false);
      working.current = false;
    }
  }
  async function check() {
    if (!pending || working.current) return;
    working.current = true;
    lock(true);
    try {
      const result = await payment({ action: "verify", ref: pending });
      if (result.paid) {
        if (!result.test || demo) onPaid?.();
        await AsyncStorage.removeItem(key);
        store("");
        const { data } = await supabase.rpc("my_paystack_activity");
        if (data) set(data);
        note(result.test ? "Test payment verified." : "Payment verified.");
      } else note("Waiting for payment confirmation.");
    } catch {
      note("Couldn’t confirm payment. Please check again.");
    } finally {
      working.current = false;
      lock(false);
    }
  }
  if (!uid) return null;
  if (paid) return <Text style={s.title}>{paid}</Text>;
  return (
    <View style={s.box}><CardBackdrop radius={18} pattern="glass" strength={0.29} />
      <View style={s.row}>
        <Ionicons
          name={order ? "card-outline" : "logo-bitcoin"}
          color={order ? colors.blue : "#bf7800"}
          size={22}
        />
        <Text style={[s.title, { flex: 1 }]}>
          {caption
            ? caption
            : demo
              ? "Lesson access"
              : order
                ? "Order payment"
                : "Live coins · " + (state?.coins || 0)}
        </Text>
      </View>
      {!order && (
        <>
          <Text style={s.body}>GH₵1 per coin · Digital gifts only</Text>
          {!!state?.testCoins && (
            <Text style={s.body}>
              {state.testCoins} test coins · Separate from spendable coins
            </Text>
          )}
          <View style={[s.row, { flexWrap: "wrap" }]}>
            {[1, 5, 10, 20, 50, 100, 300, 500].map((n) => (
              <Pressable
                disabled={busy || !!pending}
                key={n}
                onPress={() => choose(n)}
                style={{
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: n === coins ? "#d6e9ff" : "white",
                }}
              >
                <Text style={s.title}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {config?.enabled && (!demo || config.testing) ? (
        <>
          <Text style={s.body}>
            {config.testing
              ? "Test mode · No money, seller payouts or spendable coins."
              : "Pay by card or mobile money with Paystack."}
          </Text>
          <Pressable
            disabled={busy}
            style={s.pay}
            onPress={() =>
              Alert.alert(
                config.testing ? "Test checkout" : "Confirm payment",
                "GH₵" +
                  (order ? Number(total) : coins).toFixed(2) +
                  " via Paystack." +
                  (live ? " Leaving Fixora may disconnect you from Live." : ""),
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Continue", onPress: start },
                ],
              )
            }
          >
            <Text style={[s.title, { color: "white" }]}>
              {busy
                ? "Please wait…"
                : (pending ? "Resume" : config.testing ? "Test" : "Pay") +
                  " · GH₵" +
                  (order ? Number(total) : coins).toFixed(2)}
            </Text>
          </Pressable>
        </>
      ) : (
        <Text style={s.body}>
          {config
            ? "Paystack is not connected yet."
            : "Checking payment options…"}
        </Text>
      )}
      {!!pending && (
        <Pressable disabled={busy} onPress={check}>
          <Text style={[s.title, { padding: 8, color: colors.blue }]}>
            Check payment status
          </Text>
        </Pressable>
      )}
      {!!message && <Text style={s.body}>{message}</Text>}
    </View>
  );
}
const s = StyleSheet.create({
  box: { backgroundColor: "#f2f6fb", padding: 14, borderRadius: 18, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 14, fontFamily: "JakartaBold", color: colors.ink },
  body: {
    fontFamily: "Jakarta",
    fontSize: 13,
    lineHeight: 19,
    color: "#44546b",
  },
  pay: {
    padding: 14,
    borderRadius: 22,
    backgroundColor: "#10274c",
    alignItems: "center",
  },
});
