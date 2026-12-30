import { CardBackdrop } from "../../components/CardBackdrop";
import { Logo } from "../../components/DeviceField";
import { Scene } from "../../components/Scene";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Pressable } from "../../components/TouchFeedback";
import { useSwipe } from "../../components/OrderKit";
import { repairStatus } from "../../constants/repairStatus";
import { read, save, currentAccount } from "../../data/device";
import { getMyRepairerDashboardData } from "../../data/fixoraRepository";

const steps: Record<string, [string, string]> = {
  requested: ["New", "Review request"],
  matching: ["New", "Review request"],
  accepted: ["Accepted", "Send quote"],
  diagnosing: ["Assessing", "Send quote"],
  quoted: ["Quote sent", "Awaiting customer approval"],
  approved: ["Approved", "Awaiting handover choice"],
  delivery: ["Delivery", "Confirm receipt"],
  handover: ["Handover", "Confirm receipt"],
  received: ["Received", "Start fixing"],
  in_progress: ["Fixing", "Mark as Done"],
  ready: ["Fixed", "Awaiting customer confirmation"],
  not_fixed: ["Not fixed", "View reason"],
};
const blue = "#215DD9";
const menuItems = [
  {
    label: "Analytics",
    path: "/business?tab=Repairs",
    icon: "stats-chart-outline",
  },
  { label: "Services", path: "/services-manage", icon: "construct-outline" },
] as const;

type DashboardData = {
  profile: any;
  jobs: any[];
  services: string[];
  reviewCount: number;
  averageRating: number;
};

export default function RepairerDashboard() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(
    () => read<DashboardData | null>("dashboard") || null,
  );
  const uid = currentAccount();
  useEffect(() => {
    if (data) save("dashboard", data, uid);
  }, [data, uid]);
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState("");

  const [revision, retry] = useState(0),
    [refreshing, refresh] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!data) setLoading(true);
      setError("");
      getMyRepairerDashboardData()
        .then((result) => {
          if (active) setData(result as DashboardData);
        })
        .catch((reason) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : "Could not load your repairer dashboard.",
            );
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            refresh(false);
          }
        });
      return () => {
        active = false;
      };
    }, [revision, uid]),
  );

  const all = data?.jobs || [];
  const [filter, applyFilter] = useState("All");
  const waiting = all.filter((j) =>
    ["requested", "matching"].includes(j.status),
  );
  const working = all.filter((j) =>
    [
      "accepted",
      "diagnosing",
      "quoted",
      "approved",
      "delivery",
      "handover",
      "received",
      "in_progress",
      "ready",
    ].includes(j.status),
  );
  const fixed = working.filter((j) => j.status === "ready").length;
  const done = all.filter((j) => j.status === "completed");
  const [menu, showMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList>(null);
  const groups: Record<string, any[]> = {
    All: all,
    New: waiting,
    Active: working,
    Done: done,
  };
  const swipe = useSwipe(Object.keys(groups), filter, (next) => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    applyFilter(next);
  });
  const close = () => showMenu(false);
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.button}
          onPress={() => router.back()}
        >
          <Ionicons name="chevron-back" size={23} color="#111" />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          Repairer dashboard
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Workshop menu"
          accessibilityState={{ expanded: menu }}
          style={styles.button}
          onPress={() => showMenu(true)}
        >
          <Ionicons name="menu" size={26} color="#111" />
        </Pressable>
      </View>
      <Modal
        visible={menu}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable
          accessibilityLabel="Close menu"
          onPress={close}
          style={styles.scrim}
        />
        <View
          style={[
            styles.menu,
            { top: insets.top + 50, right: insets.right + 14 },
          ]}
        >
          {menuItems.map(({ label, path, icon }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              style={styles.option}
              onPress={() => {
                close();
                router.push(path as never);
              }}
            >
              <Ionicons name={icon} size={19} color="#111" />
              <Text style={styles.bold}>{label}</Text>
              <Ionicons name="chevron-forward" size={16} color="#777" />
            </Pressable>
          ))}
        </View>
      </Modal>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {loading ? (
        <ActivityIndicator color="#111" style={{ marginTop: 32 }} />
      ) : (
        <>
          <Animated.View
            entering={FadeInDown.duration(250)}
            style={styles.summary}
          >
            <Pressable
              style={styles.hero}
              accessibilityRole="button"
              accessibilityLabel={
                working.length +
                " active jobs, " +
                fixed +
                " fixed. Show active jobs"
              }
              onPress={() => swipe.move(swipe.items.indexOf("Active"))}
            ><CardBackdrop radius={21} pattern="glass" strength={0.14} />
              <View pointerEvents="none" style={styles.art}>
                <Scene name="repair" width={98} />
              </View>
              <Text style={styles.heroLabel}>Active jobs</Text>
              <Text style={styles.count}>{working.length}</Text>
              <Text style={styles.progressText}>
                {fixed} of {working.length} fixed
              </Text>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${(100 * fixed) / Math.max(working.length, 1)}%`,
                    },
                  ]}
                />
              </View>
            </Pressable>
            <View style={styles.metrics}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/repair-orders?work=1" as never)}
                style={styles.metric}
              ><CardBackdrop radius={16} pattern="silk" strength={0.29} />
                <Ionicons name="time-outline" size={20} color={blue} />
                <View style={styles.metricBody}>
                  <Text style={styles.caption}>Pending</Text>
                  <Text style={styles.value}>{waiting.length}</Text>
                </View>
                <Ionicons name="chevron-forward" size={14} color="#8795AC" />
              </Pressable>
              <View style={styles.metric}><CardBackdrop radius={16} pattern="orbit" strength={0.29} />
                <Ionicons name="star-outline" size={20} color={blue} />
                <View style={styles.metricBody}>
                  <Text style={styles.caption}>Rating</Text>
                  <Text numberOfLines={1} style={styles.value}>
                    {data?.reviewCount ? data.averageRating.toFixed(1) : "—"}
                    {!!data?.reviewCount && (
                      <Text style={styles.caption}> ({data.reviewCount})</Text>
                    )}
                  </Text>
                </View>
              </View>
            </View>
          </Animated.View>
          <View style={styles.tabs}>
            {swipe.items.map((label, i) => {
              const selected = label === filter;
              return (
                <Pressable
                  key={label}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => swipe.move(i)}
                  style={[styles.tab, selected && styles.selected]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.chip, selected && styles.white]}
                  >
                    {label} {groups[label].length}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flex: 1 }} {...swipe.handlers}>
            <FlatList
              ref={list}
              data={groups[filter]}
              keyExtractor={(job) => job.id}
              refreshing={refreshing}
              onRefresh={() => {
                refresh(true);
                retry((v) => v + 1);
              }}
              contentContainerStyle={styles.content}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {error
                    ? "Pull down to retry."
                    : filter === "All"
                      ? "New repair requests will appear here."
                      : filter === "Done"
                        ? "No completed jobs yet."
                        : "No " + filter.toLowerCase() + " jobs right now."}
                </Text>
              }
              renderItem={({ item: job, index }) => {
                const [stage, next] = steps[job.status] ?? [
                  repairStatus[job.status] || job.status,
                  "View details",
                ];
                const model = job.device_model?.trim();
                const brand = job.device_brand?.trim();
                const title =
                  [
                    brand &&
                    !model?.toLowerCase().startsWith(brand.toLowerCase())
                      ? brand
                      : "",
                    model,
                  ]
                    .filter(Boolean)
                    .join(" ") ||
                  job.device_category ||
                  "Repair request";
                const category = job.device_category || "";
                const fallback = /tablet|ipad/i.test(category)
                  ? "Tablets"
                  : /computer|laptop|macbook/i.test(category)
                    ? "Computers"
                    : /phone/i.test(category)
                      ? "Phones"
                      : category;
                return (
                  <Animated.View
                    entering={
                      index < 6
                        ? FadeInDown.duration(200).delay(index * 28)
                        : undefined
                    }
                  >
                    <Pressable
                      accessibilityRole="button"
                      style={styles.job}
                      onPress={() =>
                        router.push(("/repair-orders?id=" + job.id) as never)
                      }
                    ><CardBackdrop radius={18} pattern="ribbon" strength={0.18} />
                      <View style={styles.thumb}>
                        <Logo
                          label={brand || category || "Device"}
                          model={model?.replace(/^Apple /i, "") || fallback}
                        />
                      </View>
                      <View style={styles.details}>
                        <View style={styles.line}>
                          <Text numberOfLines={1} style={styles.device}>
                            {title}
                          </Text>
                          <Text style={styles.status}>{stage}</Text>
                        </View>
                        {!!job.issue && (
                          <Text style={styles.meta} numberOfLines={1}>
                            {job.issue}
                          </Text>
                        )}
                        <View style={styles.line}>
                          <Text style={styles.next} numberOfLines={2}>
                            {next} ›
                          </Text>
                          <Text style={styles.date}>
                            {new Date(job.created_at).toLocaleDateString(
                              "en-GB",
                              { day: "numeric", month: "short" },
                            )}
                          </Text>
                        </View>
                      </View>
                    </Pressable>
                  </Animated.View>
                );
              }}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F4F6FA" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    overflow: "hidden",
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontFamily: "JakartaBold",
    fontSize: 18,
    color: "#111",
  },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "#0003" },
  menu: {
    position: "absolute",
    width: 210,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 5,
    elevation: 6,
  },
  option: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingHorizontal: 13,
    minHeight: 50,
  },
  bold: {
    fontFamily: "JakartaBold",
    fontSize: 14,
    color: "#111",
    flexShrink: 1,
  },
  summary: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 8,
    gap: 10,
  },
  hero: {
    flex: 1.55,
    backgroundColor: "#0B2047",
    borderRadius: 21,
    padding: 15,
    overflow: "hidden",
    justifyContent: "space-between",
  },
  art: { position: "absolute", right: -4, top: 6, opacity: 0.65 },
  heroLabel: { fontFamily: "JakartaBold", fontSize: 14, color: "#EFF5FF" },
  count: { fontFamily: "JakartaBold", fontSize: 35, color: "white" },
  progressText: {
    fontFamily: "Jakarta",
    fontSize: 12,
    color: "#D0E1FF",
    marginTop: 6,
  },
  track: {
    height: 5,
    borderRadius: 4,
    backgroundColor: "#334C78",
    marginTop: 8,
    overflow: "hidden",
  },
  fill: { height: 5, backgroundColor: "#81B8FF", borderRadius: 4 },
  metrics: { flex: 1, gap: 8 },
  metric: {
    flex: 1,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#E6EBF3",
    borderRadius: 16,
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  metricBody: { flex: 1 },
  caption: { fontFamily: "Jakarta", fontSize: 12, color: "#566780" },
  value: { fontFamily: "JakartaBold", fontSize: 18, color: "#112446" },
  tabs: {
    flexDirection: "row",
    gap: 6,
    marginHorizontal: 16,
    marginVertical: 14,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
    borderRadius: 18,
    backgroundColor: "#E7ECF4",
    paddingHorizontal: 5,
  },
  selected: { backgroundColor: blue },
  chip: { fontSize: 13, fontFamily: "JakartaBold", color: "#435470" },
  white: { color: "white" },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  job: {
    backgroundColor: "white",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5EAF2",
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 9,
  },
  thumb: {
    width: 56,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#F4F7FB",
    overflow: "hidden",
  },
  details: { flex: 1, gap: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  device: {
    flex: 1,
    fontFamily: "JakartaBold",
    fontSize: 15,
    color: "#122342",
  },
  meta: { fontFamily: "Jakarta", fontSize: 13, color: "#57677D" },
  status: {
    fontFamily: "JakartaBold",
    fontSize: 11,
    color: "#224E9E",
    backgroundColor: "#EBF2FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 9,
  },
  next: { flex: 1, fontFamily: "JakartaBold", fontSize: 12, color: blue },
  date: { fontFamily: "Jakarta", fontSize: 11, color: "#68768C" },
  empty: {
    textAlign: "center",
    marginTop: 38,
    color: "#555",
    fontFamily: "Jakarta",
  },
  error: { marginHorizontal: 18, color: "#333", fontFamily: "JakartaBold" },
});
