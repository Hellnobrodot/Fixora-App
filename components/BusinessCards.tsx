import { useEffect, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { BadgeCheck, ChevronRight } from "lucide-react-native";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";
import { useRouter } from "expo-router";
import A, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
  useReducedMotion,
} from "react-native-reanimated";
import { Pressable } from "./TouchFeedback";
import { supabase } from "../supabase";
import { read, save } from "../data/device";
export function Badges({ large = false }) {
  const y = useSharedValue(0),
    reduce = useReducedMotion();
  useEffect(() => {
    if (!reduce)
      y.value = withRepeat(withTiming(-5, { duration: 1300 }), -1, true);
    return () => cancelAnimation(y);
  }, [reduce]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <A.View
      style={[
        a,
        {
          width: large ? 122 : 74,
          height: large ? 120 : 64,
          justifyContent: "flex-end",
        },
      ]}
    >
      <BadgeCheck
        size={large ? 99 : 54}
        color="white"
        fill="#1378ff"
        strokeWidth={1.6}
      />
      <View style={{ position: "absolute", right: 0, top: 3 }}>
        <BadgeCheck
          size={large ? 68 : 42}
          color="white"
          fill="#efa813"
          strokeWidth={1.7}
        />
      </View>
    </A.View>
  );
}
export function BusinessCards({
  vendor,
  uid,
}: {
  vendor: boolean;
  uid: string;
}) {
  const router = useRouter(),
    go = (path: string) => router.push(path as never);
  const [metrics, set] = useState<string[]>(() => read("metrics" + uid) || []);
  useEffect(() => {
    let active = true;
    supabase.rpc("seller_card_metrics").then(({ data }) => {
      if (active && data) {
        const [code, n] = Object.entries(data.balance || {})[0] || ["GHS", 0];
        const rows = [
          data.shop || "Set up",
          (code === "GHS" ? "GH₵" : code) + " " + Number(n).toLocaleString(),
          String(data.products),
          String(data.orders),
        ];
        set(rows);
        save("metrics" + uid, rows, uid);
      }
    });
    return () => {
      active = false;
    };
  }, [uid]);
  const icons = ["storefront", "wallet", "cube", "receipt"] as const,
    quick = ["briefcase", "construct", "stats-chart", "school"] as const;
  return (
    <View
      style={{
        backgroundColor: "#f5f6f9",
        padding: 12,
        borderRadius: 26,
        gap: 14,
        marginVertical: 14,
      }}
    >
      <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
        {["Shop", "Balance", "Products", "Orders"].map((label, i) => {
          const Icon = icons[i];
          return (
            <Pressable
              key={label}
              onPress={() =>
                go(
                  i === 3
                    ? "/vendor-orders"
                    : "/vendor-shop?section=" + label.toLowerCase(),
                )
              }
              style={[
                s.card,
                {
                  flexBasis: "46%",
                  flexGrow: 1,
                  backgroundColor: i === 1 ? colors.blue : "white",
                },
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 14,
                }}
              >
                <View style={s.circle}>
                  <FilledIcon name={Icon} size={19} color={colors.ink} />
                </View>
                <ChevronRight
                  size={17}
                  color={i === 1 ? "white" : colors.ink}
                />
              </View>
              <Text style={[s.sub, i === 1 && { color: "white" }]}>
                {label}
              </Text>
              {metrics[i] != null ? (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[s.number, i === 1 && { color: "white" }]}
                >
                  {metrics[i]}
                </Text>
              ) : (
                <View
                  style={{
                    height: 23,
                    width: "65%",
                    borderRadius: 7,
                    backgroundColor: "#e1e8f5",
                  }}
                />
              )}
            </Pressable>
          );
        })}
      </View>
      <Text style={s.heading}>Quick actions</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {["Services", "Repairs", "Analytics", "Courses"].map((label, i) => {
          const Icon = quick[i];
          return (
            <Pressable
              key={label}
              onPress={() =>
                go(
                  [
                    "/services-manage",
                    "/repair-orders?work=1",
                    "/business?tab=" + (vendor ? "Shop" : "Repairs"),
                    "/learn",
                  ][i],
                )
              }
              style={{
                flex: 1,
                paddingVertical: 12,
                alignItems: "center",
                gap: 6,
                borderRadius: 16,
                backgroundColor: "white",
              }}
            >
              <View style={s.circle}>
                <FilledIcon name={Icon} size={18} color={colors.ink} />
              </View>
              <Text
                adjustsFontSizeToFit
                numberOfLines={1}
                style={[s.sub, { fontSize: 11 }]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        style={[s.card, { flexDirection: "row", alignItems: "center", gap: 8 }]}
        onPress={() => go("/membership")}
      >
        <Badges />
        <View style={{ flex: 1 }}>
          <Text style={s.heading}>Get Verified</Text>
          <Text style={s.sub}>Compare badge plans</Text>
        </View>
        <ChevronRight size={18} />
      </Pressable>
      <Pressable onPress={() => go("/boost")}>
        <Text
          style={[
            s.heading,
            { textAlign: "center", color: colors.blue, padding: 6 },
          ]}
        >
          Promotions & ad settings
        </Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  card: { borderRadius: 16, padding: 14, backgroundColor: "white", gap: 4 },
  circle: { backgroundColor: "white", padding: 8, borderRadius: 32 },
  heading: { fontFamily: "JakartaBold", fontSize: 15, color: "#112343" },
  number: { fontFamily: "JakartaBold", fontSize: 19, color: "#0f1e39" },
  sub: { fontFamily: "JakartaSemi", color: "#435375", fontSize: 13 },
});
