import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "../constants/theme";
import { askRepairAssistant, listRepairers } from "../data/fixoraRepository";

type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  needsProfessional?: boolean;
};
type Repairer = { user_id?: string; id?: string; service_area?: string; profile?: { id?: string; full_name?: string; username?: string; location?: string; avatar_url?: string } };

const quickQuestions = [
  "My phone will not charge",
  "My battery looks swollen",
  "My screen is cracked",
];

export function RepairAssistant({ onOpenRepairer }: { onOpenRepairer: (id: string) => void }) {
  const [messages, setMessages] = useState<AssistantMessage[]>([{
    id: "welcome",
    role: "assistant",
    content: "Tell me what is wrong with your device. I’ll suggest safe checks and let you know when it’s better to use a repairer.",
  }]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  const [repairers, setRepairers] = useState<Repairer[]>([]);
  const messageList = useRef<ScrollView | null>(null);

  const sendMessage = async (override?: string) => {
    const question = (override ?? draft).trim();
    if (!question || sending) return;
    const userMessage: AssistantMessage = { id: `${Date.now()}-user`, role: "user", content: question };
    const history = [...messages, userMessage].slice(-9).map(item => ({ role: item.role, content: item.content }));
    setMessages(current => [...current, userMessage]);
    setDraft("");
    setSending(true);
    setError("");
    try {
      const answer = await askRepairAssistant(question, history.slice(0, -1));
      setMessages(current => [...current, {
        id: `${Date.now()}-assistant`,
        role: "assistant",
        content: answer.reply,
        needsProfessional: answer.needsProfessional,
      }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not get repair advice.");
    } finally {
      setSending(false);
    }
  };

  const findRepairers = async () => {
    if (searching) return;
    setSearching(true);
    setError("");
    try {
      const Location = await import("expo-location");
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        throw new Error("Allow location access to find approved repairers near you.");
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const places = await Location.reverseGeocodeAsync({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
      const place = places[0];
      const areaTerms = [place?.city, place?.district, place?.region]
        .filter((value): value is string => Boolean(value && value.trim().length > 2))
        .map(value => value.toLowerCase());
      if (!areaTerms.length) throw new Error("Could not identify your area. Try again outside or check location settings.");
      const rows = await listRepairers() as Repairer[];
      const matches = rows.filter(repairer => {
        const serviceArea = [repairer.service_area, repairer.profile?.location]
          .filter(Boolean).join(" ").toLowerCase();
        return areaTerms.some(area => serviceArea.includes(area));
      });
      const label = [place?.city || place?.district, place?.region].filter(Boolean).join(", ");
      setLocationLabel(label || "your area");
      setRepairers(matches);
      if (!matches.length) setError(`No approved repairers with a matching service area are listed for ${label || "your area"}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not find repairers near you.");
    } finally {
      setSearching(false);
    }
  };

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={styles.banner}>
      <View style={styles.bannerIcon}><Ionicons name="construct-outline" size={19} color="#fff" /></View>
      <View style={styles.bannerCopy}>
        <Text style={styles.bannerTitle}>Repair guide</Text>
        <Text style={styles.bannerSubtitle}>Practical, safety-first advice</Text>
      </View>
      <View style={styles.secureTag}><Ionicons name="shield-checkmark-outline" size={13} color={colors.green} /><Text style={styles.secureText}>Safety first</Text></View>
    </View>
    <ScrollView
      ref={messageList}
      style={styles.messages}
      contentContainerStyle={styles.messageContent}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => messageList.current?.scrollToEnd({ animated: true })}
    >
      {messages.map(message => <View key={message.id} style={[styles.messageRow, message.role === "user" && styles.userRow]}>
        {message.role === "assistant" && <View style={styles.assistantAvatar}><Ionicons name="construct-outline" size={15} color={colors.blue} /></View>}
        <View style={[styles.bubble, message.role === "user" ? styles.userBubble : styles.assistantBubble]}>
          <Text style={[styles.messageText, message.role === "user" && styles.userText]}>{message.content}</Text>
          {message.needsProfessional && <Pressable onPress={() => void findRepairers()} disabled={searching} style={styles.findButton}>
            {searching ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="location-outline" size={16} color="#fff" />}
            <Text style={styles.findButtonText}>{searching ? "Finding repairers…" : "Find approved repairers near me"}</Text>
          </Pressable>}
        </View>
      </View>)}
      {sending && <View style={styles.typing}><ActivityIndicator size="small" color={colors.blue} /><Text style={styles.typingText}>Checking safe repair advice…</Text></View>}
      {!!locationLabel && repairers.length > 0 && <View style={styles.repairerResults}>
        <Text style={styles.resultsTitle}>Approved repairers near {locationLabel}</Text>
        {repairers.slice(0, 5).map((repairer, index) => {
          const id = String(repairer.user_id || repairer.profile?.id || repairer.id || "");
          const name = repairer.profile?.full_name || repairer.profile?.username || "Fixora repairer";
          const area = repairer.service_area || repairer.profile?.location || "Area not listed";
          return <Pressable key={id || index} disabled={!id} onPress={() => onOpenRepairer(id)} style={styles.repairerRow}>
            <View style={styles.repairerIcon}><Ionicons name="construct-outline" size={16} color={colors.blue} /></View>
            <View style={styles.repairerCopy}><Text numberOfLines={1} style={styles.repairerName}>{name}</Text><Text style={styles.repairerArea}>{area}</Text></View>
            <Ionicons name="chevron-forward" size={17} color={colors.muted} />
          </Pressable>;
        })}
      </View>}
      {!error && messages.length === 1 && <View style={styles.quickQuestions}>
        <Text style={styles.quickTitle}>Try asking</Text>
        {quickQuestions.map(question => <Pressable key={question} onPress={() => void sendMessage(question)} disabled={sending} style={styles.quickChip}>
          <Text style={styles.quickText}>{question}</Text><Ionicons name="arrow-up" size={14} color={colors.blue} />
        </Pressable>)}
      </View>}
    </ScrollView>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <View style={styles.composer}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={() => void sendMessage()}
        placeholder="Describe the repair problem…"
        placeholderTextColor={colors.muted}
        returnKeyType="send"
        multiline
        editable={!sending}
        maxLength={1200}
        accessibilityLabel="Ask the repair guide"
        style={styles.input}
      />
      <Pressable onPress={() => void sendMessage()} disabled={!draft.trim() || sending} accessibilityRole="button" accessibilityLabel="Send repair question" style={[styles.sendButton, (!draft.trim() || sending) && styles.sendDisabled]}>
        <Ionicons name="arrow-up" size={20} color="#fff" />
      </Pressable>
    </View>
    <Text style={styles.disclaimer}>Advice is not a substitute for an in-person inspection.</Text>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8F9FC" },
  banner: { minHeight: 58, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: colors.line },
  bannerIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  bannerCopy: { flex: 1, marginLeft: 10 },
  bannerTitle: { color: colors.ink, fontSize: 13, fontWeight: "900" },
  bannerSubtitle: { color: colors.muted, fontSize: 10, marginTop: 2 },
  secureTag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: "#EAF6EF" },
  secureText: { color: colors.green, fontSize: 9, fontWeight: "800" },
  messages: { flex: 1 },
  messageContent: { paddingHorizontal: 14, paddingTop: 15, paddingBottom: 18 },
  messageRow: { flexDirection: "row", alignItems: "flex-end", gap: 7, marginBottom: 12 },
  userRow: { justifyContent: "flex-end" },
  assistantAvatar: { width: 27, height: 27, borderRadius: 14, backgroundColor: "#E7F0FF", alignItems: "center", justifyContent: "center" },
  bubble: { maxWidth: "84%", borderRadius: 18, paddingHorizontal: 13, paddingVertical: 10 },
  assistantBubble: { backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 5 },
  userBubble: { backgroundColor: colors.blue, borderBottomRightRadius: 5 },
  messageText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  userText: { color: "#fff" },
  findButton: { minHeight: 38, borderRadius: 12, backgroundColor: colors.blue, paddingHorizontal: 10, marginTop: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  findButtonText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  typing: { alignSelf: "flex-start", marginLeft: 34, marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 7 },
  typingText: { color: colors.muted, fontSize: 10 },
  quickQuestions: { marginLeft: 34, marginTop: 5, gap: 7 },
  quickTitle: { color: colors.muted, fontSize: 10, fontWeight: "800", marginBottom: 1 },
  quickChip: { alignSelf: "flex-start", minHeight: 34, paddingHorizontal: 11, borderRadius: 17, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 7 },
  quickText: { color: colors.ink, fontSize: 10, fontWeight: "700" },
  repairerResults: { marginLeft: 34, marginTop: 3, marginBottom: 12, padding: 11, borderRadius: radius.lg, backgroundColor: "#fff", borderWidth: 1, borderColor: colors.line },
  resultsTitle: { color: colors.ink, fontSize: 11, fontWeight: "900", marginBottom: 5 },
  repairerRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.line },
  repairerIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: "#EAF2FF", alignItems: "center", justifyContent: "center" },
  repairerCopy: { flex: 1 },
  repairerName: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  repairerArea: { color: colors.muted, fontSize: 9, marginTop: 2 },
  error: { color: colors.accent, fontSize: 11, lineHeight: 16, paddingHorizontal: 14, paddingBottom: 6 },
  composer: { minHeight: 54, marginHorizontal: 12, marginTop: 5, marginBottom: 3, paddingLeft: 13, paddingRight: 6, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff", flexDirection: "row", alignItems: "center" },
  input: { flex: 1, maxHeight: 100, paddingVertical: 10, color: colors.ink, fontSize: 12 },
  sendButton: { width: 37, height: 37, borderRadius: 19, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" },
  sendDisabled: { opacity: 0.45 },
  disclaimer: { textAlign: "center", color: colors.muted, fontSize: 9, paddingBottom: 7, paddingTop: 2 },
});
