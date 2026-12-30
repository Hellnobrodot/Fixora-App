import { CardBackdrop } from "./CardBackdrop";
import { useState, useCallback } from "react";
import { Text, View, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { StudioArt } from "./StudioArt";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
export function Monetization() {
  const uid = useAuth().session?.user.id,
    router = useRouter();
  const [progress, set] = useState<any>(),
    [busy, lock] = useState(false),
    [retry, refresh] = useState(0),
    [error, fail] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      fail(false);
      supabase.rpc("monetization_progress").then(({ data, error }) => {
        if (active) {
          fail(!!error || !data);
          if (data) set({ ...data, uid });
        }
      });
      return () => {
        active = false;
      };
    }, [uid, retry]),
  );
  const p = progress?.uid === uid ? progress : null;
  if (error)
    return (
      <Pressable onPress={() => refresh((n) => n + 1)}>
        <Text style={s.label}>Couldn’t check eligibility. Tap to retry.</Text>
      </Pressable>
    );
  if (!p) return <ActivityIndicator color={colors.blue} />;
  const rows = [
    ["1,000 followers", p.followers, 1000, "Audience"],
    ["100,000 post views in the last 30 days", p.views, 100000, "Analytics"],
    ["Approved vendor or repairer", Number(p.business), 1, "Business suite"],
    ["Verification check mark", Number(p.verified), 1, "Business suite"],
  ] as const;
  async function toggle() {
    if (p.eligible)
      return router.push("/studio?page=Business%20suite" as never);
    lock(true);
    const { data, error } = await supabase.rpc("monetization_progress", {
      remind: !p.waiting,
    });
    lock(false);
    if (error) return Alert.alert("Couldn’t save your reminder");
    set({ ...data, uid });
  }
  return (
    <View
      style={{
        gap: 14,
        backgroundColor: "white",
        padding: 16,
        borderRadius: 16,
      }}
    >
      <CardBackdrop radius={16} pattern="glass" strength={0.22} />
      <Text
        style={{ fontFamily: "JakartaSemi", color: "#484b54", fontSize: 16 }}
      >
        {p.eligible ? "You’re eligible" : "Your progress"}
      </Text>
      <Text
        style={{
          fontFamily: "JakartaBold",
          fontSize: 29,
          letterSpacing: -1,
          lineHeight: 35,
        }}
      >
        Fixora{"\n"}Monetization
      </Text>
      {(
        [
          ["Offer repair services", "services", "#fff0bf"],
          ["Sell your products", "shop", "#e1f5ff"],
          ["Grow your audience", "followers", "#ebe5ff"],
        ] as const
      ).map(([title, name, bg]) => (
        <Pressable
          key={name}
          onPress={() =>
            router.push(
              (name === "followers"
                ? "/studio?page=Audience"
                : !p.business
                  ? "/profile/join"
                  : name === "shop"
                    ? "/studio?page=Business%20suite"
                    : "/services-manage") as never,
            )
          }
          style={[s.banner, { backgroundColor: bg }]}
        ><CardBackdrop radius={15} pattern="ribbon" strength={0.42} />
          <Text style={[s.label, { flex: 1 }]}>{title}</Text>
          <StudioArt name={name} size={111} />
        </Pressable>
      ))}
      <Text style={{ fontFamily: "JakartaBold", fontSize: 19, marginTop: 8 }}>
        To join, you must have
      </Text>
      {rows.map(([label, n, max, page]) => (
        <Pressable
          key={label}
          style={{ flexDirection: "row", gap: 10, paddingVertical: 5 }}
          onPress={() =>
            router.push(("/studio?page=" + encodeURIComponent(page)) as never)
          }
        >
          <FilledIcon
            name={n >= max ? "checkmark-circle" : "ellipse"}
            color={n >= max ? colors.blue : "#dfe3ea"}
            size={20}
          />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={s.label}>{label}</Text>
            {max > 1 && (
              <>
                <View
                  style={{
                    height: 6,
                    borderRadius: 4,
                    overflow: "hidden",
                    backgroundColor: "#ebedf2",
                  }}
                >
                  <View
                    style={{
                      height: 6,
                      backgroundColor: colors.blue,
                      width: (Math.min(100, (100 * n) / max) + "%") as any,
                    }}
                  />
                </View>
                <Text style={s.small}>
                  {Number(n).toLocaleString("en-US")} /{" "}
                  {max.toLocaleString("en-US")}
                </Text>
              </>
            )}
          </View>
        </Pressable>
      ))}
      <Text style={s.small}>
        Only views from other members on active posts count. Eligibility is
        checked hourly.
      </Text>
      <Pressable
        disabled={busy}
        onPress={toggle}
        style={{
          padding: 15,
          backgroundColor: colors.blue,
          borderRadius: 28,
          alignItems: "center",
        }}
      >
        <Text style={[s.label, { color: "white" }]}>
          {busy
            ? "Saving…"
            : p.eligible
              ? "Open business suite"
              : p.waiting
                ? "Turn off eligibility reminder"
                : "Notify me when I’m eligible"}
        </Text>
      </Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  label: {
    fontFamily: "JakartaBold",
    fontSize: 16,
    lineHeight: 23,
    color: "#101217",
  },
  small: {
    fontFamily: "JakartaSemi",
    fontSize: 14,
    lineHeight: 20,
    color: "#474f5d",
  },
  banner: {
    borderRadius: 15,
    paddingLeft: 16,
    paddingRight: 4,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 85,
  },
});
