import { workshops } from "../../data/workshops";
import { useCachedRows } from "../../data/screenCache";
import { Image } from "../../components/DeviceImage";
import { Places } from "../../components/Places";
import { Scene } from "../../components/Scene";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors } from "../../constants/theme";
import { IconButton } from "../../components/IconButton";
import {
  createRepairRequest,
  listRepairers,
  getMySettings,
  getCurrentProfile,
} from "../../data/fixoraRepository";

export default function MatchedRepairers() {
  const router = useRouter();
  const { issue, issueDetails, category, brand, model } = useLocalSearchParams<{
    issue?: string;
    issueDetails?: string;
    category?: string;
    brand?: string;
    model?: string;
  }>();
  const [allRepairers, setRepairers, cached, uid] =
    useCachedRows<any>("repairers");
  const [query, search] = useState("");
  const [problem, describe] = useState("");
  const [selected, pick] = useState("");
  const repairers = [...allRepairers, ...workshops(uid)]
    .filter((r: any) =>
      [
        r.business_name,
        r.profile?.full_name,
        r.service_area,
        r.services,
        r.description,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .filter((r) => uid && (r.user_id || r.profile?.id || r.id) !== uid);
  const [loading, setLoading] = useState(!cached);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [address, setAddress] = useState("");
  useEffect(() => {
    let active = true;
    listRepairers()
      .then(async (rows) => {
        const prefs = await getMySettings().catch(() => null);
        if (prefs?.nearby_recommendations) {
          const me = await getCurrentProfile().catch(() => null);
          const area = me?.location?.split(",")[0].trim().toLowerCase();
          if (area) {
            const match = (r: any) =>
              Number(
                String(r.service_area || r.profile?.location || "")
                  .toLowerCase()
                  .includes(area),
              );
            rows.sort((a, b) => match(b) - match(a));
          }
        }
        if (active) setRepairers(rows as any[]);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load approved repairers.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const submitRequest = async (repairer: any) => {
    const repairerId = String(
      repairer.user_id || repairer.profile?.id || repairer.id || "",
    );
    if (!repairerId) {
      setError("This repairer has no linked Fixora account.");
      return;
    }
    if (!uid || repairerId === uid) {
      setError("Choose a different repairer for this request.");
      return;
    }
    setBusyId(String(repairer.listing || repairerId));
    setError("");
    try {
      const request = await createRepairRequest({
        repairer_id: repairerId,
        device_category: String(category || "Phone"),
        device_brand: String(brand || "Other"),
        device_model: String(model || "Not specified"),
        issue: String(issue || problem.trim() || "Device repair"),
        issue_details:
          [
            repairer.listing &&
              repairer.business_name + " · " + repairer.service_area,
            issueDetails,
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
        address: address.trim() || undefined,
      });
      router.replace({
        pathname: "/repair/confirmation",
        params: {
          requestId: String(request.id),
          issue: String(issue || problem.trim() || "Device repair"),
          repairer:
            repairer.business_name ||
            repairer.profile?.full_name ||
            repairer.profile?.username ||
            "Fixora repairer",
          device: [brand, model].filter(Boolean).join(" "),
        },
      } as never);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not submit this repair request.",
      );
    } finally {
      setBusyId("");
    }
  };
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.topBar}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "800" }}>
            Find a repairer
          </Text>
          <View style={s.spacer} />
        </View>
        <View
          style={{
            marginTop: 18,
            padding: 14,
            borderRadius: 18,
            backgroundColor: colors.soft,
          }}
        >
          <Text style={s.resultsTitle}>
            {String(issue || "Device repair")} · {String(category || "Phone")}
            {brand ? " · " + brand : ""}
            {model ? ` · ${String(model)}` : ""}
          </Text>
          {!!issueDetails && (
            <Text style={{ color: colors.ink, fontSize: 14, marginTop: 6 }}>
              {issueDetails}
            </Text>
          )}
          <Text
            style={{
              fontFamily: "JakartaSemi",
              color: colors.muted,
              fontSize: 14,
              marginTop: 5,
            }}
          >
            Select a workshop, then send your request for a quote.
          </Text>
        </View>
        <Text
          style={{
            color: colors.ink,
            fontSize: 14,
            fontWeight: "800",
            marginTop: 18,
            marginBottom: 7,
          }}
        >
          Your area (optional)
        </Text>
        <Places select={setAddress} />{" "}
        <TextInput
          value={address}
          onChangeText={setAddress}
          placeholder="Area or address"
          placeholderTextColor={colors.muted}
          style={{
            minHeight: 48,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 14,
            paddingHorizontal: 13,
            color: colors.ink,
          }}
        />
        {loading && (
          <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} />
        )}
        {!!error && (
          <Text
            accessibilityRole="alert"
            style={{ color: "#D74747", fontSize: 14, marginTop: 12 }}
          >
            {error}
          </Text>
        )}
        {!issue && (
          <TextInput
            style={field}
            value={problem}
            onChangeText={describe}
            placeholder="What needs fixing?"
            maxLength={180}
          />
        )}
        <TextInput
          style={field}
          placeholder="Search area, region, service or name"
          value={query}
          onChangeText={search}
        />
        <Text style={[s.resultsTitle, { marginTop: 18 }]}>
          {repairers.length} workshops
        </Text>
        {!loading && !repairers.length && (
          <Text style={s.area}>Try another town or service.</Text>
        )}
        {repairers.map((item, index) => {
          const id = String(
            item.listing ||
              item.user_id ||
              item.profile?.id ||
              item.id ||
              index,
          );
          const name =
            item.business_name ||
            item.profile?.full_name ||
            item.profile?.username ||
            "Fixora repairer";
          const avatar = item.profile?.avatar_url;
          const rating = Number(item.average_rating);
          const reviews = Number(item.review_count ?? item.rating_count ?? 0);
          return (
            <Pressable
              key={id}
              disabled={Boolean(busyId)}
              onPress={() => (selected === id ? submitRequest(item) : pick(id))}
              style={({ pressed }) => [
                s.repairerCard,
                selected === id && {
                  borderWidth: 1,
                  borderColor: colors.blue,
                  backgroundColor: "#eff6ff",
                },
                pressed && s.pressed,
              ]}
            >
              {avatar ? (
                <Image source={{ uri: avatar }} style={s.profileImage} />
              ) : (
                <View
                  style={[
                    s.profileImage,
                    { alignItems: "center", justifyContent: "center" },
                  ]}
                >
                  <Ionicons
                    name="construct-outline"
                    size={22}
                    color={colors.blue}
                  />
                </View>
              )}
              <View style={s.repairerCopy}>
                <Text style={s.repairerName} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={s.area}>
                  {item.service_area ||
                    item.profile?.location ||
                    "Location not listed"}
                </Text>
                <Text style={s.area}>
                  {Array.isArray(item.services)
                    ? item.services.join(" · ")
                    : item.services}
                </Text>
                <View style={s.metaRow}>
                  {Number.isFinite(rating) && rating > 0 ? (
                    <Text style={s.rating}>★ {rating.toFixed(1)}</Text>
                  ) : (
                    <Text style={s.reviews}>New profile</Text>
                  )}
                  {reviews > 0 ? (
                    <Text style={s.reviews}>({reviews} reviews)</Text>
                  ) : null}
                </View>
                <Text style={s.price}>
                  {busyId === id
                    ? "Submitting request…"
                    : selected === id
                      ? "Send request"
                      : "Select workshop"}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { paddingHorizontal: 16, paddingBottom: 28 },
  topBar: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  spacer: { width: 42 },
  resultsTitle: { fontSize: 17, fontFamily: "JakartaBold", color: colors.ink },
  repairerCard: {
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  profileImage: {
    height: 52,
    width: 52,
    borderRadius: 26,
    backgroundColor: colors.soft,
  },
  repairerCopy: { flex: 1, gap: 4 },
  repairerName: { fontFamily: "JakartaBold", fontSize: 16, color: colors.ink },
  area: { fontSize: 14, color: colors.muted },
  metaRow: { flexDirection: "row", gap: 6 },
  rating: { fontWeight: "700", color: colors.ink },
  reviews: { fontSize: 14, color: colors.muted },
  price: {
    fontFamily: "JakartaBold",
    color: colors.ink,
    fontSize: 14,
    marginTop: 4,
  },
  pressed: { opacity: 0.7 },
});

const field = {
  backgroundColor: "#f3f6fb",
  padding: 14,
  borderRadius: 16,
  fontSize: 16,
  fontFamily: "JakartaSemi",
  color: "#14243d",
  marginTop: 12,
};
