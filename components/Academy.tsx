import { CardBackdrop } from "./CardBackdrop";
import { useState, useCallback } from "react";
import { Text, View, ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "./DeviceImage";
import { Art } from "./ServiceArt";
import { Pressable } from "./TouchFeedback";
import { ui } from "./OrderKit";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
export function useAcademy() {
  const [saved, store, loaded, uid] = useCachedRows<any>("courses-v3"),
    [guest, show] = useState<any[]>(),
    set = uid ? store : show,
    [error, warn] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      supabase
        .from("tutorials")
        .select(
          "id,author_id,title,price,kind,starts_at,cover_url,slug,duration_minutes,author:profiles!tutorials_author_id_fkey(full_name)",
        )
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .then(({ data, error }) => {
          if (active) {
            warn(!!error);
            if (data) set(data);
          }
        });
      return () => {
        active = false;
      };
    }, [set]),
  );
  return {
    rows: uid ? saved : guest || [],
    ready: uid ? loaded : !!guest,
    error,
    uid,
  };
}
const covers = [
  require("../assets/academy/4219862.jpg"),
  require("../assets/academy/607812.jpg"),
  require("../assets/academy/1092644.jpg"),
  require("../assets/academy/3394650.jpg"),
  require("../assets/academy/699122.jpg"),
  require("../assets/academy/1181244.jpg"),
  require("../assets/academy/47261.jpg"),
  require("../assets/academy/4526407.jpg"),
  require("../assets/academy/788946.jpg"),
  require("../assets/academy/3825517.jpg"),
  require("../assets/academy/6755064.jpg"),
  require("../assets/academy/3825582.jpg"),
  require("../assets/academy/7639370.jpg"),
  require("../assets/academy/1181675.jpg"),
  require("../assets/academy/3829227.jpg"),
  require("../assets/academy/4792719.jpg"),
  require("../assets/academy/4219863.jpg"),
  require("../assets/academy/3825582.jpg"),
  require("../assets/academy/3586249.jpg"),
  require("../assets/academy/4145190.jpg"),
];
export function Cover({ item: x }: { item: any }) {
  const photo = x.slug?.startsWith("academy-demo-")
    ? covers[Number(x.slug.slice(13))]
    : null;
  return x.cover_url || photo ? (
    <View style={{ width: "100%", aspectRatio: 1.42, borderRadius: 14, overflow: "hidden" }}>
    <Image
      source={x.cover_url ? { uri: x.cover_url } : photo}
      style={{ position: "absolute", width: "100%", height: "100%" }}
      resizeMode="cover"
    />
    </View>
  ) : (
    <Art cover title={x.title} />
  );
}
export function fee(x: any) {
  return +x.price ? "GH₵ " + Number(x.price).toFixed(2) : "Free";
}
export function CourseCard({
  item: x,
  wide = false,
}: {
  item: any;
  wide?: boolean;
}) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push(("/lesson?id=" + x.id) as never)}
      style={[ui.card, { width: wide ? 215 : "48.5%", padding: 9, gap: 7, marginBottom: 9, overflow: "hidden" }]}
    ><CardBackdrop radius={20} pattern="glass" strength={0.29} />
      <Cover item={x} />
      <Text
        style={{ fontFamily: "JakartaSemi", fontSize: 14, color: "#141414" }}
        numberOfLines={2}
      >
        {x.title}
      </Text>
      <Text style={[ui.meta, { fontSize: 12 }]} numberOfLines={1}>
        {x.author?.full_name || "Fixora Academy"}
      </Text>
      <Text style={{ fontFamily: "JakartaSemi", fontSize: 13 }}>
        {fee(x)} · {x.kind === "Class" ? "Class" : "Course"}
        {x.slug?.startsWith("academy-demo-") ? " · Demo" : ""}
      </Text>
      {Date.parse(x.starts_at) > Date.now() && (
        <Text style={ui.meta}>
          {new Date(x.starts_at).toLocaleDateString()}
        </Text>
      )}
    </Pressable>
  );
}
export function CourseRail() {
  const { rows } = useAcademy(),
    router = useRouter();
  if (!rows.length) return null;
  return (
    <View style={{ gap: 11 }}>
      <Pressable style={ui.row} onPress={() => router.push("/learn")}>
        <Text style={[ui.title, { flex: 1 }]}>Featured courses</Text>
        <Text style={ui.meta}>See all</Text>
        <Ionicons name="chevron-forward" size={16} />
      </Pressable>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12 }}
      >
        {rows
          .filter((x) => x.kind !== "Class")
          .slice(0, 8)
          .map((x) => (
            <CourseCard key={x.id} item={x} wide />
          ))}
      </ScrollView>
    </View>
  );
}
