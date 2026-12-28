import {read,save,currentAccount} from "../../data/device"
import {useEffect as useStoreResult} from "react"
import {Dialog as Alert} from "../../components/Dialogs"
import { supabase } from "../../supabase";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton } from "../../components/IconButton";
import { colors } from "../../constants/theme";
import { getMyRepairerDashboardData } from "../../data/fixoraRepository";

type DashboardData = {
  profile: any;
  jobs: any[];
  services: string[];
  reviewCount: number;
  averageRating: number;
};

export default function RepairerDashboard() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(()=>read<DashboardData | null>("dashboard")||null);
  const uid=currentAccount();useStoreResult(()=>{if(data)save("dashboard",data,uid)},[data,uid,"dashboard"])
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(!data);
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
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const [pending, setPending] = useState(false);
  const advance = (job: any, status: string) =>
    Alert.alert(
      "Update repair",
      status.replace(/_/g, " ") + " · " + job.issue,
      [
        { text: "Back" },
        {
          text: "Confirm",
          onPress: async () => {
            if (pending) return;
            setPending(true);
            try {
              const { data: auth } = await supabase.auth.getUser();
              if (!auth.user) throw Error();
              const { data, error } = await supabase
                .from("repair_requests")
                .update({ status })
                .eq("id", job.id)
                .eq("repairer_id", auth.user.id)
                .eq("status", job.status)
                .select()
                .single();
              if (error) throw error;
              setData((old) =>
                old
                  ? {
                      ...old,
                      jobs: old.jobs.map((j) => (j.id === job.id ? data : j)),
                    }
                  : old,
              );
            } catch {
              Alert.alert(
                "Could not update this job",
                "Reload the dashboard and try again.",
              );
            } finally {
              setPending(false);
            }
          },
        },
      ],
    );
  const transitions: Record<string, string[]> = {
    requested: ["accepted", "rejected"],
    matching: ["accepted", "rejected"],
    accepted: ["diagnosing"],
    diagnosing: ["in_progress"],
    quoted: ["in_progress"],
    in_progress: ["ready"],
    ready: ["completed"],
  };
  const jobs = data?.jobs || [];
  const services = data?.services || [];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <IconButton name="chevron-back" onPress={() => router.back()} />
          <Text style={styles.title}>Repairer dashboard</Text>
          <View style={styles.spacer} />
        </View>
        <Text style={styles.subtitle}>
          Your repair work, service list, and customer feedback.
        </Text>
        {loading ? (
          <ActivityIndicator color={colors.blue} style={{ marginTop: 34 }} />
        ) : (
          <>
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            {(!error||data) && (
              <View style={styles.metrics}>
                <Metric
                  icon="wallet"
                  color="#687387"
                  label="Balance"
                  value="Unavailable"
                  note="Until payment records exist"
                  compact
                />
                <Metric
                  icon="construct"
                  color={colors.blue}
                  label="Jobs"
                  value={String(jobs.length)}
                  note="Assigned repair requests"
                />
                <Metric
                  icon="build"
                  color={colors.green}
                  label="Services"
                  value={String(services.length)}
                  note="Listed in your profile"
                />
              </View>
            )}
            {(!error||data) && (
              <View style={styles.reviewCard}>
                <View style={styles.reviewIcon}>
                  <Ionicons name="star" size={17} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Customer reviews</Text>
                  <Text style={styles.cardCopy}>
                    {data?.reviewCount
                      ? `${data.averageRating > 0 ? data.averageRating.toFixed(1) : "—"} average · ${data.reviewCount} reviews`
                      : "No reviews recorded yet"}
                  </Text>
                </View>
              </View>
            )}
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Services</Text>
              <Text style={styles.sectionCount}>{services.length}</Text>
            </View>
            {services.length ? (
              <View style={styles.serviceList}>
                {services.map((service) => (
                  <View key={service} style={styles.servicePill}>
                    <Ionicons
                      name="checkmark-circle"
                      size={15}
                      color={colors.green}
                    />
                    <Text style={styles.serviceText}>{service}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.empty}>
                No services are listed on your repairer profile yet.
              </Text>
            )}
            <View style={[styles.sectionHead, { marginTop: 24 }]}>
              <Text style={styles.sectionTitle}>Recent jobs</Text>
              <Text style={styles.sectionCount}>{jobs.length}</Text>
            </View>
            {jobs.map((job) => (
              <View key={job.id}>
                <View style={styles.jobRow}>
                  <View style={styles.jobIcon}>
                    <Ionicons
                      name="phone-portrait-outline"
                      size={17}
                      color={colors.blue}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {[job.device_brand, job.device_model]
                        .filter(Boolean)
                        .join(" ") ||
                        job.device_category ||
                        "Repair request"}
                    </Text>
                    <Text style={styles.cardCopy} numberOfLines={1}>
                      {job.issue || "Repair request"}
                    </Text>
                  </View>
                  <Text style={styles.jobStatus}>
                    {String(job.status || "New").replace(/_/g, " ")}
                  </Text>
                </View>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                >
                  {transitions[job.status]?.map((next) => (
                    <Pressable
                      disabled={pending}
                      onPress={() => advance(job, next)}
                      key={next}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor:
                          next === "rejected" ? colors.ink : colors.blue,
                      }}
                    >
                      <Text
                        style={{
                          color: "white",
                          fontFamily: "JakartaBold",
                          textTransform: "capitalize",
                        }}
                      >
                        {next === "accepted"
                          ? "Accept"
                          : next === "rejected"
                            ? "Decline"
                            : "Mark " + next.replace(/_/g, " ")}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
            {!jobs.length && (
              <Text style={styles.empty}>
                No repair requests have been assigned to you yet.
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({
  icon,
  color,
  label,
  value,
  note,
  compact = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  label: string;
  value: string;
  note: string;
  compact?: boolean;
}) {
  return (
    <View style={styles.metricTile}>
      <View style={[styles.metricIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, compact && styles.metricUnavailable]}>
        {value}
      </Text>
      <Text style={styles.metricNote}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 18, paddingBottom: 42 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800" },
  spacer: { width: 42 },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 16,
  },
  metrics: { flexDirection: "row", gap: 8 },
  metricTile: {
    flex: 1,
    minHeight: 130,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 11,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  metricLabel: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  metricValue: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: "900",
    marginTop: 3,
  },
  metricUnavailable: { color: colors.muted, fontSize: 12, marginTop: 8 },
  metricNote: {
    color: colors.muted,
    fontSize: 9,
    marginTop: 4,
    lineHeight: 12,
  },
  reviewCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 13,
    borderRadius: 16,
    backgroundColor: colors.soft,
    marginTop: 12,
  },
  reviewIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#d69616",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  cardCopy: { color: colors.muted, fontSize: 11, marginTop: 3 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 25,
    marginBottom: 10,
  },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  sectionCount: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  serviceList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  servicePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: "#edf8f1",
  },
  serviceText: { color: colors.ink, fontSize: 11, fontWeight: "700" },
  jobRow: {
    minHeight: 66,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  jobIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  jobStatus: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "800",
    textTransform: "capitalize",
    maxWidth: 78,
  },
  empty: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    paddingVertical: 12,
  },
  error: { color: colors.accent, fontSize: 12, marginTop: 18 },
});
