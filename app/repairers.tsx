import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, SafeAreaView, ScrollView, Text, View, StyleSheet, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { colors, radius } from "../constants/theme";
import { IconButton } from "../components/IconButton";
import { listRepairers } from "../data/fixoraRepository";

export default function MatchedRepairers() {
  const router = useRouter();
  const [repairers, setRepairers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listRepairers().then(rows => { if (active) setRepairers(rows as any[]); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load approved repairers."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.header}><IconButton name="chevron-back" onPress={() => router.back()} /><Text style={styles.title}>Approved repairers</Text><View style={styles.spacer} /></View>
    <Text style={styles.sub}>Repairers approved to offer services on Fixora.</Text>
    {loading && <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!loading && !error && repairers.length === 0 && <Text style={styles.empty}>No approved repairers are available right now.</Text>}
    {repairers.map((item, index) => {
      const id = String(item.user_id || item.profile?.id || item.id || index);
      const name = item.business_name || item.profile?.full_name || item.profile?.username || "Fixora repairer";
      const area = item.service_area || item.profile?.location || "Location not listed";
      const rating = Number(item.average_rating);
      const image = item.profile?.avatar_url;
      return <Pressable key={id} onPress={() => router.push({ pathname: "/profile/[id]", params: { id } } as never)} style={styles.card}>
        {image ? <Image source={{ uri: image }} style={styles.icon} /> : <View style={[styles.icon, styles.iconFallback]}><Ionicons name="construct-outline" size={22} color={colors.blue} /></View>}
        <View style={styles.copy}><Text style={styles.name}>{name}</Text><Text style={styles.meta}>{area}</Text><Text style={styles.price}>{rating > 0 ? `★ ${rating.toFixed(1)}` : "Approved repairer"}</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>;
    })}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 19, fontWeight: "800", color: colors.ink },
  spacer: { width: 42 },
  sub: { fontSize: 13, color: colors.muted, marginTop: 15, marginBottom: 15 },
  card: { padding: 15, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 11 },
  icon: { width: 48, height: 48, borderRadius: 16 },
  iconFallback: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1 },
  name: { fontSize: 15, fontWeight: "800", color: colors.ink },
  meta: { fontSize: 11, color: colors.muted, marginTop: 4 },
  price: { fontSize: 12, fontWeight: "700", color: colors.ink, marginTop: 5 },
  error: { color: colors.accent, textAlign: "center", marginTop: 18 },
  empty: { color: colors.muted, textAlign: "center", padding: 20, marginTop: 12 },
});
