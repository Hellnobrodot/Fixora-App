import { CardBackdrop } from "../../components/CardBackdrop";
import {CopyId} from "../../components/OrderKit"
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Pressable } from "../../components/TouchFeedback";
import { SafeAreaView, View, Text, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { colors, radius } from "../../constants/theme";
import { getRepairRequest } from "../../data/fixoraRepository";

export default function RepairConfirmation() {
  const router = useRouter();
  const { issue, repairer, device, requestId } = useLocalSearchParams<{ issue?: string; repairer?: string; device?: string; requestId?: string }>();
  const [request, setRequest] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!requestId) { setError("No saved repair request was provided."); return; }
    getRepairRequest(String(requestId)).then(row => {
      if (!row) setError("The saved repair request could not be found.");
      else setRequest(row);
    }).catch(reason => setError(reason instanceof Error ? reason.message : "Could not verify the saved request."));
  }, [requestId]);
  const status = request?.status ? String(request.status) : request ? "submitted" : "Verifying saved request…";
  return <SafeAreaView style={styles.safe}><View style={styles.content}>
    <View style={styles.icon}><Ionicons name={request ? "checkmark" : "time-outline"} size={38} color="#fff" /></View>
    <Text style={styles.heading}>{request ? "Repair request sent" : "Verifying request"}</Text>
    <Text style={styles.sub}>{request ? "The repairer reviews your request first. You’ll approve the quote before handing over your device." : error || "Checking the saved repair request."}</Text>
    <View style={styles.card}><CardBackdrop radius={16} pattern="glass" strength={0.29} />
      <Text style={styles.label}>Repairer</Text><Text style={styles.value}>{String(repairer || "Selected repairer")}</Text>
      <Text style={styles.label}>Device</Text><Text style={styles.value}>{String(device || "Selected device")}</Text>
      <Text style={styles.label}>Issue</Text><Text style={styles.value}>{String(issue || "Selected repair issue")}</Text>
      <Text style={styles.label}>Saved request status</Text><Text style={styles.value}>{status==='requested'?'Pending review':status}</Text>
      {requestId ? <><Text style={styles.label}>Request ID</Text><CopyId value={requestId}/></> : null}
    </View>
    {request ? <Pressable style={({ pressed }) => [styles.cta, pressed && styles.pressed]} onPress={() => router.push({ pathname: "/tracking", params: { requestId: String(requestId) } } as never)}><Text style={styles.ctaText}>Track repair request</Text></Pressable> : null}
    <Pressable style={({ pressed }) => [styles.cta, !request && { backgroundColor: colors.muted }, pressed && styles.pressed]} onPress={() => router.replace("/")}><Text style={styles.ctaText}>Back to Fixora</Text></Pressable>
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { padding: 24, flex: 1, justifyContent: "center" },
  icon: { alignSelf: "center", width: 76, height: 76, borderRadius: radius.lg, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  heading: { fontSize: 28, fontWeight: "800", color: colors.ink, textAlign: "center", marginTop: 20 },
  sub: { fontSize: 14, lineHeight: 21, color: colors.muted, textAlign: "center", marginTop: 8 },
  card: { marginTop: 24, borderRadius: radius.md, backgroundColor: colors.soft, padding: 17 },
  label: { fontSize: 11, color: colors.muted, marginTop: 8 },
  value: { fontSize: 14, fontWeight: "800", color: colors.ink, marginTop: 3 },
  cta: { height: 54, borderRadius: radius.md, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", marginTop: 22 },
  ctaText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  pressed: { opacity: 0.8 },
});
