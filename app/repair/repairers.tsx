import { WorkshopSearch } from "../../components/WorkshopSearch";
import { defaultsUrl } from "../../components/identity";
import { Logo } from "../../components/DeviceField";
import { areaPoint, rankAreas } from "../../data/repairDistance";
import type { Point } from "../../components/geography";
import * as Location from "expo-location";
import { workshops } from "../../data/workshops";
import { useCachedRows } from "../../data/screenCache";
import { Image } from "../../components/DeviceImage";
import { Places } from "../../components/Places";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Composer } from "../../components/Composer";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useEffect, useState } from "react";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import { StyleSheet, Text, TextInput, View } from "react-native";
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
  const [allRepairers, setRepairers, cached, uid] = useCachedRows<any>("repairers");
  const [query, search] = useState("");
  const [problem, describe] = useState("");
  const [warn, show] = useState(false);
  const sending = useRef(false);
  const [gps, setGPS] = useState<Point>(),
    [chosen, choose] = useState<Point>(),
    [profileArea, setArea] = useState<Point>();
  const [address, setAddress] = useState("");
  const origin = chosen || areaPoint(address) || gps || profileArea;
  const repairers = rankAreas([...allRepairers, ...workshops(uid)], origin)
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
  const [busyId, setBusyId] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(!cached);
    setGPS(undefined);
    setArea(undefined);
    async function locate() {
      const prefs = await getMySettings();
      if (!active || prefs?.nearby_recommendations === false) return;
      void getCurrentProfile()
        .then((me) => {
          if (active) setArea(areaPoint(me?.location || ""));
        })
        .catch(() => {});
      const permission = await Location.getForegroundPermissionsAsync();
      if (!active) return;
      if (
        permission.granted ||
        (permission.status === "undetermined" &&
          (await Location.requestForegroundPermissionsAsync()).granted)
      ) {
        const last = await Location.getLastKnownPositionAsync({
          maxAge: 300000,
          requiredAccuracy: 1000,
        });
        const pos =
          last ||
          (await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }));
        if (active) setGPS(pos.coords);
        return;
      }
    }
    const delay = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    const directory = listRepairers()
      .then((rows) => {
        if (active) setRepairers(rows);
      })
      .catch(() => {
        if (active) setError("Could not refresh workshops.");
      });
    Promise.all([
      delay(1200),
      Promise.race([directory, delay(6000)]),
      Promise.race([locate().catch(() => {}), delay(4800)]),
    ]).then(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [uid]);
  const submitRequest = async (repairer: any) => {
    if (sending.current) return;
    if (!category || !issue?.trim()) {
      show(true);
      return;
    }
    const repairerId = String(
      repairer.user_id || repairer.profile?.id || repairer.id || "",
    );
    if (!repairerId) {
      setError("This repairer has no linked Brelap account.");
      return;
    }
    if (!uid || repairerId === uid) {
      setError("Choose a different repairer for this request.");
      return;
    }
    sending.current = true;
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
            "Brelap repairer",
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
      sending.current = false;
      setBusyId("");
    }
  };
  if (loading && !cached)
    return (
      <SafeAreaView style={s.safe}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <WorkshopSearch />
      </SafeAreaView>
    );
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.resultsTitle}>
                {String(issue || "Device repair")} ·{" "}
                {String(category || "Phone")}
                {brand ? " · " + brand : ""}
                {model ? ` · ${String(model)}` : ""}
              </Text>
            </View>
            <View
              style={{
                width: 72,
                height: 82,
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "white",
                borderRadius: 16,
              }}
            >
              <View style={{ transform: [{ scale: 1.25 }] }}>
                <Logo
                  label={brand || category || "Phone"}
                  model={
                    model ||
                    (/tablet/i.test(category || "")
                      ? "Tablets"
                      : /laptop|computer/i.test(category || "")
                        ? "Computers"
                        : "Phones")
                  }
                />
              </View>
            </View>
          </View>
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
        <Places
          select={(label, p) => {
            setAddress(label);
            choose(p);
          }}
        />{" "}
        <TextInput
          value={address}
          onChangeText={(value) => {
            setAddress(value);
            choose(undefined);
          }}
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
        {!!error && (
          <Text
            accessibilityRole="alert"
            style={{ color: "#D74747", fontSize: 14, marginTop: 12 }}
          >
            {error}
          </Text>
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
        <Text style={[s.area, { marginVertical: 8 }]}>
          {origin
            ? "Closest areas first · Approximate distances"
            : "Select an area to sort by distance"}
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
            "Brelap repairer";
          const avatar = item.profile?.avatar_url;
          const rating = Number(item.average_rating);
          const reviews = Number(item.review_count ?? item.rating_count ?? 0);
          return (
            <View
              key={id}

              style={s.repairerCard}
            >
              <Photo uri={avatar} name={name} index={item.listing || index} />
              <View style={s.repairerCopy}>
                <Text style={s.repairerName} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={s.area}>
                  {item.service_area ||
                    item.profile?.location ||
                    "Location not listed"}
                  {item.km != null
                    ? " · " +
                      (item.km < 1
                        ? "<1"
                        : item.km.toFixed(item.km < 10 ? 1 : 0)) +
                      " km"
                    : ""}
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
                <Pressable
                  disabled={!!busyId}
                  onPress={() => submitRequest(item)}
                  style={{
                    backgroundColor: colors.blue,
                    borderRadius: 18,
                    alignSelf: "flex-start",
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    marginTop: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "JakartaBold",
                      fontSize: 14,
                      color: "white",
                    }}
                  >
                    {busyId === id ? "Sending…" : "Send request"}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>
      {warn && (
        <Composer fit close={() => show(false)}>
          <View style={{ alignItems: "center", paddingVertical: 18, gap: 14 }}>
            <Ionicons name="construct-outline" size={38} color={colors.blue} />
            <Text style={{ fontFamily: "JakartaBold", fontSize: 18 }}>
              What needs fixing?
            </Text>
            <Text>Choose your device and the issue first.</Text>
            <Pressable
              style={{
                backgroundColor: colors.blue,
                padding: 15,
                borderRadius: 24,
              }}
              onPress={() => {
                show(false);
                router.push("/repair/options");
              }}
            >
              <Text style={{ color: "white", fontFamily: "JakartaBold" }}>
                Choose device & issue
              </Text>
            </Pressable>
          </View>
        </Composer>
      )}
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
    paddingHorizontal: 10,
    borderRadius: 18,
    marginVertical: 3,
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

function Photo({
  uri,
  name,
  index,
}: {
  uri?: string;
  name: string;
  index: number;
}) {
  const [broken, fail] = useState<string>();
  const fallback = defaultsUrl + "avatar" + (index % 16) + ".jpg";
  return (
    <Image
      accessibilityLabel={name}
      source={{ uri: uri && broken !== uri ? uri : fallback }}
      onError={() => fail(uri)}
      style={s.profileImage}
    />
  );
}
