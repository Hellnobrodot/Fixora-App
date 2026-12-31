import {ContentSkeleton} from "../../components/ContentSkeleton";
import { RepairDecision } from "../../components/RepairDecision";
import { Logo } from "../../components/DeviceField";
import { BlurView } from "expo-blur";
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
    icon: "stats-chart",
  },
  { label: "Services", path: "/services-manage", icon: "construct" },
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
        >
          <BlurView
            intensity={22}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        </Pressable>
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
        <ContentSkeleton kind="cards" count={2}/>
      ) : (
        <>
          <Animated.View
            entering={FadeInDown.duration(250)}
            style={styles.summary}
          >
            {[
              {
                label: "Requests",
                value: waiting.length,
                target: "New",
                icon: "mail" as const,
              },
              {
                label: "Active",
                value: working.length,
                target: "Active",
                icon: "construct" as const,
              },
              {
                label: "Returned",
                value: done.length,
                target: "Done",
                icon: "checkmark-circle" as const,
              },
            ].map(({ label, value, target, icon }) => (
              <Pressable
                key={target}
                accessibilityRole="button"
                onPress={() => swipe.move(swipe.items.indexOf(target))}
                style={[
                  styles.tile,
                  filter === target && { backgroundColor: "#102950" },
                ]}
              >
                <Ionicons
                  name={icon}
                  size={20}
                  color={filter === target ? "white" : blue}
                />
                <Text
                  style={[
                    styles.count,
                    {
                      fontSize: 24,
                      color: filter === target ? "white" : "#102950",
                    },
                  ]}
                >
                  {value}
                </Text>
                <Text
                  style={[
                    styles.caption,
                    {
                      fontFamily: "JakartaSemi",
                      fontSize: 13,
                      color: filter === target ? "#e4efff" : "#354969",
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
          <Animated.View
            entering={FadeInDown.duration(230)}
            style={{
              marginHorizontal: 16,
              marginTop: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Pressable style={{ flex: 1 }} onPress={() => swipe.move(2)}>
              <Text style={styles.bold}>
                {
                  working.filter((j) =>
                    ["delivery", "handover"].includes(j.status),
                  ).length
                }{" "}
                inbound · {fixed} ready for collection
              </Text>
            </Pressable>
            <Ionicons name="star" size={16} color={blue} />
            <Text style={styles.bold}>
              {data?.reviewCount
                ? data.averageRating.toFixed(1) + " (" + data.reviewCount + ")"
                : "Unrated"}
            </Text>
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
                const [stage, next] = job.counter_amount
                  ? ["New offer", "Review GH₵ " + job.counter_amount]
                  : job.status === "handover" &&
                      ["Bus", "Rider"].includes(job.dispatch)
                    ? ["On the way", job.dispatch + " · Confirm receipt"]
                    : (steps[job.status] ?? [
                        repairStatus[job.status] || job.status,
                        "View details",
                      ]);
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
                    >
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
                    {["requested", "matching"].includes(job.status) && (
                      <View style={{ marginBottom: 14 }}>
                        <RepairDecision
                          row={job}
                          provider
                          changed={(next) =>
                            setData((old) =>
                              old
                                ? {
                                    ...old,
                                    jobs: old.jobs.map((x) =>
                                      x.id === next.id ? { ...x, ...next } : x,
                                    ),
                                  }
                                : old,
                            )
                          }
                        />
                      </View>
                    )}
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
  tile: {
    flex: 1,
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#E6EBF3",
  },
  count: { fontFamily: "JakartaBold" },
  caption: { fontFamily: "Jakarta", fontSize: 14, color: "#566780" },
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
  next: { flex: 1, fontFamily: "JakartaBold", fontSize: 14, color: blue },
  date: { fontFamily: "Jakarta", fontSize: 11, color: "#68768C" },
  empty: {
    textAlign: "center",
    marginTop: 38,
    color: "#555",
    fontFamily: "Jakarta",
  },
  error: { marginHorizontal: 18, color: "#333", fontFamily: "JakartaBold" },
});
