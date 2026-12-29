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
  const done = all.filter((j) => j.status === "completed");
  const [menu, showMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList>(null);
  const groups: Record<string, any[]> = {
    All: all,
    New: waiting,
    Active: working,
    Completed: done,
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
          <View style={styles.summary}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/repair-orders?work=1" as never)}
              style={styles.pending}
            >
              <Text style={styles.bold}>{waiting.length} awaiting review</Text>
              <Ionicons name="arrow-forward" size={16} color="#111" />
            </Pressable>
            {!!data?.reviewCount && (
              <View style={styles.rating}>
                <Ionicons name="star" color="#111" size={13} />
                <Text style={styles.meta}>
                  {data.averageRating.toFixed(1)} ({data.reviewCount})
                </Text>
              </View>
            )}
          </View>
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
                  <Text style={[styles.number, selected && styles.white]}>
                    {groups[label].length}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.caption, selected && styles.white]}
                  >
                    {label}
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
                      : "No " + filter.toLowerCase() + " jobs right now."}
                </Text>
              }
              renderItem={({ item: job }) => (
                <Pressable
                  accessibilityRole="button"
                  style={styles.job}
                  onPress={() =>
                    router.push(("/repair-orders?id=" + job.id) as never)
                  }
                >
                  <View style={styles.details}>
                    <Text numberOfLines={1} style={styles.device}>
                      {[job.device_brand, job.device_model]
                        .filter(Boolean)
                        .join(" ") ||
                        job.device_category ||
                        "Repair request"}
                    </Text>
                    {!!job.issue && (
                      <Text style={styles.meta} numberOfLines={1}>
                        {job.issue}
                      </Text>
                    )}
                    <View style={styles.line}>
                      <Text style={styles.status}>
                        {repairStatus[job.status] || job.status}
                      </Text>
                      <Text style={styles.caption}>
                        {new Date(job.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" color="#666" size={18} />
                </Pressable>
              )}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "white" },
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
    alignItems: "center",
    paddingHorizontal: 18,
    gap: 10,
  },
  pending: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
  },
  rating: { flexDirection: "row", alignItems: "center", gap: 5 },
  tabs: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    backgroundColor: "#f4f4f4",
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 3,
  },
  selected: { backgroundColor: "#111" },
  white: { color: "white" },
  number: { fontSize: 19, fontFamily: "JakartaBold", color: "#111" },
  caption: { fontSize: 12, fontFamily: "Jakarta", color: "#555" },
  content: { paddingHorizontal: 18, paddingBottom: 32 },
  job: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    gap: 12,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  details: { flex: 1, gap: 3 },
  device: { fontFamily: "JakartaBold", fontSize: 16, color: "#111" },
  meta: { fontFamily: "Jakarta", fontSize: 13, color: "#555" },
  line: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 4,
  },
  status: {
    fontFamily: "JakartaBold",
    fontSize: 12,
    color: "#222",
    backgroundColor: "#f4f4f4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  empty: {
    textAlign: "center",
    marginTop: 38,
    color: "#555",
    fontFamily: "Jakarta",
  },
  error: { marginHorizontal: 18, color: "#333", fontFamily: "JakartaBold" },
});
