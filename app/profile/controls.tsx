import { Authenticator } from "../../components/Verification";
import { Dialog as Alert } from "../../components/Dialogs";
import { useState, useCallback } from "react";
import { Pressable } from "../../components/TouchFeedback";
import {
  Text,
  View,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Share,
} from "react-native";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { supabase } from "../../supabase";
import { colors } from "../../constants/theme";
import { ProfileDetailShell } from "../../components/ProfileDetailShell";
import { Scene } from "../../components/Scene";
import { useAuth } from "../../data/AuthContext";
import { getCurrentProfile, getMySettings } from "../../data/fixoraRepository";

const pages: Record<string, [string, string[]]> = {
  "Privacy center": [
    "Your profile and public posts can be seen by others. Block a member from their profile to stop direct messages and new follows.",
    [
      "Edit profile",
      "Blocked users",
      "Privacy policy",
      "Data & account controls",
    ],
  ],
  "Security center": [
    "Review where you’re signed in and protect access to your account.",
    [
      "Login devices / active sessions",
      "Two-factor authentication",
      "Reset password",
    ],
  ],
  "Login devices / active sessions": [
    "Sessions registered for your account. Device names depend on what the app reports.",
    ["Sign out other devices"],
  ],
  "Two-factor authentication": [
    "Review the verification methods enrolled on your account.",
    ["Login devices / active sessions"],
  ],
  "Data & account controls": [
    "Share a copy of your profile and preferences, edit your information or request account deletion.",
    ["Share my data", "Edit profile", "Request deletion"],
  ],
  "Blocked users": [
    "Blocking removes mutual follows. Unblocking lets you interact again without restoring those follows.",
    [],
  ],
  "Privacy policy": [
    "Your profile, public posts and stories are visible to other members. Messages, orders and repair requests use your account details. Delivery uses the pickup and destination you select. Review permissions in your phone settings.",
    ["Data & account controls", "Report a problem"],
  ],
  Terms: [
    "Use accurate information about devices and services. Check the price, condition, delivery terms and seller before placing an order. Keep a record of agreed repairs.",
    ["Community guidelines", "Report a problem"],
  ],
  "Community guidelines": [
    "Share useful repair advice. Respect other members’ privacy. Do not post someone’s contact details, impersonate a seller, harass members or list counterfeit products.",
    ["Report a problem"],
  ],
  "Report a problem": [
    "Describe what happened and which screen you were using. Leave out passwords and payment information.",
    [],
  ],
  "Request deletion": [
    "Submit a request for review. Your account stays active until the request is processed.",
    [],
  ],
};
export default function Controls() {
  const { page, post } = useLocalSearchParams<{
      page: string;
      post?: string;
    }>(),
    router = useRouter(),
    { session } = useAuth();
  const [copy, links] = pages[page] || pages["Privacy center"];
  const [rows, set] = useState<any[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [details, type] = useState(""),
    [sent, done] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      async function load() {
        wait(true);
        fail("");
        try {
          if (page === "Blocked users") {
            const { data, error } = await supabase
              .from("member_blocks")
              .select(
                "blocked_id,person:profiles!member_blocks_blocked_id_fkey(username,full_name)",
              );
            if (error) throw error;
            if (live) set(data || []);
          }
          if (page === "Login devices / active sessions") {
            const { data, error } = await supabase.rpc("fixora_sessions");
            if (error) throw error;
            if (live) set(data || []);
          }
          if (page === "Two-factor authentication") {
            const { data, error } = await supabase.auth.mfa.listFactors();
            if (error) throw error;
            if (live) set(data.all.filter((f) => f.status === "verified"));
          }
        } catch (e: any) {
          if (live) fail(e.message);
        } finally {
          if (live) wait(false);
        }
      }
      void load();
      return () => {
        live = false;
      };
    }, [page]),
  );
  async function act(label: string, id?: string) {
    if (busy) return;
    if (!session) return router.push("/sign-in");
    wait(true);
    fail("");
    try {
      if (id) {
        const { error } = await supabase
          .from("member_blocks")
          .delete()
          .eq("blocked_id", id);
        if (error) throw error;
        set(rows.filter((r) => r.blocked_id !== id));
      } else if (label === "Sign out other devices") {
        const { error } = await supabase.auth.signOut({ scope: "others" });
        if (error) throw error;
        set(rows.filter((r) => r.current_device));
        Alert.alert(
          "Other sessions signed out",
          "Access may continue until existing tokens expire.",
        );
      } else if (label === "Share my data") {
        const [profile, preferences] = await Promise.all([
          getCurrentProfile(),
          getMySettings(),
        ]);
        await Share.share({
          message: JSON.stringify({ profile, preferences }, null, 2),
        });
      } else if (label === "Submit") {
        const deletion = page === "Request deletion";
        const { error } = await supabase.from("member_requests").insert({
          kind: deletion ? "deletion" : "problem",
          details: deletion
            ? "Account deletion requested"
            : ((post ? "Post " + post + "\n" : "") + details.trim()).slice(
                0,
                2000,
              ),
        });
        if (error) throw error;
        done(true);
      } else if (label === "Edit profile") router.push("/profile/edit");
      else if (label === "Reset password") router.push("/forgot-password");
      else
        router.push({ pathname: "/profile/controls", params: { page: label } });
    } catch (e: any) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <ProfileDetailShell title={page} eyebrow="FIXORA" subtitle={copy}>
      {busy && <ActivityIndicator color={colors.blue} />}
      {!!error && <Text style={s.body}>{error}</Text>}
      {!busy && !error && !rows.length && page === "Blocked users" && (
        <View style={{ alignItems: "center" }}>
          <Scene name="blocked" />
          <Text style={s.body}>No blocked users</Text>
        </View>
      )}
      {page === "Blocked users" &&
        rows.map((r) => (
          <View key={r.blocked_id} style={s.row}>
            <Text style={s.body}>
              {r.person?.full_name || r.person?.username || "Member"}
            </Text>
            <Pressable onPress={() => act("Unblock", r.blocked_id)}>
              <Text style={s.link}>Unblock</Text>
            </Pressable>
          </View>
        ))}
      {page === "Login devices / active sessions" &&
        rows.map((r, i) => (
          <View key={i} style={s.row}>
            <Text style={s.body}>
              {r.current_device ? "This device · " : ""}
              {r.device || "Unknown device"}
              {"\n"}
              {r.ip_address || "IP unavailable"}
              {"\n"}
              {new Date(r.last_seen).toLocaleString()}
            </Text>
          </View>
        ))}
      {page === "Two-factor authentication" && !busy && !error && (
        <Authenticator />
      )}
      {links.map((l) => (
        <Pressable key={l} style={s.row} onPress={() => act(l)}>
          <Text style={s.link}>{l}</Text>
        </Pressable>
      ))}
      {["Request deletion", "Report a problem"].includes(page) &&
        (sent ? (
          <Text style={s.body}>Request submitted for review</Text>
        ) : (
          <>
            {page === "Report a problem" && (
              <TextInput
                multiline
                maxLength={2000}
                placeholder="What happened?"
                value={details}
                onChangeText={type}
                style={[
                  s.body,
                  {
                    backgroundColor: colors.soft,
                    padding: 18,
                    minHeight: 140,
                    borderRadius: 18,
                  },
                ]}
              />
            )}
            <Pressable
              disabled={
                busy || (!details.trim() && page === "Report a problem")
              }
              onPress={() =>
                page === "Request deletion"
                  ? Alert.alert("Request account deletion?", copy, [
                      { text: "Cancel" },
                      { text: "Submit", onPress: () => act("Submit") },
                    ])
                  : act("Submit")
              }
              style={s.row}
            >
              <Text style={s.link}>Submit</Text>
            </Pressable>
          </>
        ))}
    </ProfileDetailShell>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 62,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  body: {
    fontSize: 16,
    fontFamily: "JakartaSemi",
    color: colors.ink,
    flexShrink: 1,
    paddingVertical: 10,
    marginRight: 12,
  },
  link: { fontSize: 16, fontFamily: "JakartaBold", color: colors.blue },
});
