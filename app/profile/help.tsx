import { useState, useCallback } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  View,
  Text,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import { useAuth } from "../../data/AuthContext";
import { supabase } from "../../supabase";
import { blue, Row, muted } from "../../components/SecurityCenter";
const faqs = [
  {
    q: "How do I request a repair?",
    a: "Choose an issue, select your device series, then add the details a repairer should know.",
  },
  {
    q: "How are repairers verified?",
    a: "Brelap profiles highlight experience, ratings, and the services each repairer offers.",
  },
  {
    q: "Can I change my device later?",
    a: "Yes. Tap the device row in Request a repair to choose a different category, brand, or series.",
  },
];
export default function Help() {
  const router = useRouter(),
    uid = useAuth().session?.user.id;
  const [history, show] = useState(false),
    [text, type] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [rows, set] = useState<any[]>([]),
    [fr, translate] = useState(false);
  const load = useCallback(async () => {
    if (!uid) return;
    const [a, b] = await Promise.all([
      supabase
        .from("member_requests")
        .select("id,details,created_at")
        .eq("owner_id", uid)
        .eq("kind", "problem")
        .is("target_id", null)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("notifications")
        .select("id,message,created_at")
        .eq("recipient_id", uid)
        .eq("type", "system")
        .like("message", "Brelap support · %")
        .order("created_at", { ascending: false })
        .limit(40),
    ]);
    fail(a.error || b.error ? "Couldn’t load full history. Tap to retry." : "");
    set(
      [...(a.data || []), ...(b.data || [])].sort(
        (x, y) => Date.parse(y.created_at) - Date.parse(x.created_at),
      ),
    );
  }, [uid]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  async function send() {
    if (!uid) return router.push("/sign-in");
    if (busy || !text.trim()) return;
    wait(true);
    try {
      const r = await supabase
        .from("member_requests")
        .insert({ kind: "problem", details: text.trim() });
      if (r.error) throw r.error;
      type("");
      show(true);
      await load();
    } catch (e: any) {
      Alert.alert("Message not sent", e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f6f6f7" }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View
          style={{
            flexDirection: "row",
            gap: 16,
            alignItems: "center",
            padding: 16,
          }}
        >
          <Pressable
            accessibilityLabel="Back"
            onPress={() => (history ? show(false) : router.back())}
          >
            <Ionicons name="arrow-back" size={24} />
          </Pressable>
          <Text style={{ flex: 1, fontWeight: "700", fontSize: 19 }}>
            Brelap Support
          </Text>
          <Pressable
            accessibilityLabel="Support history"
            onPress={() => {
              show(!history);
              void load();
            }}
          >
            <Ionicons name="time-outline" size={25} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          {history ? (
            <>
              {!!error && <Row title={error} press={load} />}
              {!rows.length && !error && <Text>No messages yet</Text>}
              {rows.map((x) => (
                <Row
                  key={x.id}
                  title={x.message || x.details}
                  sub={
                    (x.details ? "You · " : "") +
                    new Date(x.created_at).toLocaleString()
                  }
                />
              ))}
            </>
          ) : (
            <>
              <Text style={{ color: muted, textAlign: "center", margin: 12 }}>
                {new Date().toLocaleString()}
              </Text>
              <Text style={{ color: muted }}>
                <Ionicons name="headset" color={blue} size={17} /> Brelap
                Support
              </Text>
              <Row
                title={
                  fr
                    ? "Comment pouvons-nous vous aider ?"
                    : "Hi! What do you need help with?"
                }
                sub={
                  fr
                    ? "Choisissez une option ou écrivez à notre équipe."
                    : "Choose an option or send a message to the team. Never send passwords or verification codes."
                }
              />
              <Row
                title={fr ? "Mot de passe oublié" : "I forgot my password"}
                press={() => router.push("/forgot-password")}
              />
              <Row
                title={
                  fr ? "Récupérer mon compte" : "How do I recover my account?"
                }
                press={() =>
                  Alert.alert(
                    "Account recovery",
                    "Reset your password using your verified email. If you no longer have access, send support your username and a description of what happened.",
                  )
                }
              />
              <Row
                title={fr ? "Je ne peux pas me connecter" : "I can’t sign in"}
                press={() =>
                  type(
                    fr ? "Je ne peux pas me connecter. " : "I can’t sign in. ",
                  )
                }
              />
              <Pressable
                onPress={() => translate(!fr)}
                style={{
                  padding: 12,
                  borderRadius: 22,
                  backgroundColor: "white",
                  alignSelf: "flex-start",
                }}
              >
                <Text>
                  <Ionicons name="language" size={16} />{" "}
                  {fr ? "See original" : "See translation · Français"}
                </Text>
              </Pressable>
              {rows.length > 0 && (
                <Row title="View support history" press={() => show(true)} />
              )}
              {faqs.map((f) => (
                <Row
                  key={f.q}
                  title={f.q}
                  press={() => Alert.alert(f.q, f.a)}
                />
              ))}
            </>
          )}
        </ScrollView>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "white",
            borderRadius: 28,
            paddingHorizontal: 14,
            margin: 16,
          }}
        >
          <TextInput
            multiline
            value={text}
            onChangeText={type}
            maxLength={2000}
            placeholder="Send a message…"
            style={{ flex: 1, padding: 12, maxHeight: 125, fontSize: 16 }}
          />
          <Pressable
            accessibilityLabel={text ? "Send" : "More help"}
            disabled={busy}
            onPress={() =>
              text.trim()
                ? void send()
                : Alert.alert(
                    "More help",
                    "Choose a recovery option or type your question. Replies appear in support history and notifications.",
                  )
            }
          >
            <Ionicons
              name={text.trim() ? "arrow-up-circle" : "add-circle-outline"}
              size={29}
              color={text ? blue : "black"}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
