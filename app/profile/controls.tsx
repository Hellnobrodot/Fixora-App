import { FilledIcon } from "../../components/FilledIcon";
import { Image } from "../../components/DeviceImage";
import { StudioArt } from "../../components/StudioArt";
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
    "Your profile, public posts and stories are visible to other members. Messages, orders and repair requests use your account details. Delivery uses the pickup and destination you select. We store account identifiers, contact preferences, verification documents you submit and reports. Camera, media, microphone and location support uploads, calls and delivery. Brelap uses Supabase for accounts and storage. Push providers process device tokens. When enabled, Sentry processes crash and performance diagnostics. Paystack processes physical checkout. Never share a PIN or card security code.\n\nPrivate chat uses encryption and device storage. Participants can save or report messages. Delivery records can include account IDs and times. Private conversations are not used for AI training. Text you send to Repair Guide is processed separately to answer you. Avoid sensitive details. Review permissions in phone settings.",
    ["Account safety & restrictions","Data & account controls", "Report a problem"],
  ],
  Terms: [
    "Use accurate information about devices and services. Check the price, condition, delivery terms and seller before placing an order. Keep a record of agreed repairs. Paystack handles eligible physical orders. Review charges before authorizing. Report disputed orders from the order screen. Sellers must agree to fees and payout timing before settlement. A paid verification badge requires identity review and an active store entitlement. Gold indicates unpaid identity review. Neither guarantees a transaction.",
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
    "Deletion is permanent. Export your information first. You can lose posts, purchases, saved items and account access. Other people may retain messages they received. Payment and dispute records may need to be kept for legal reasons.\n\nSupport reviews requests manually. Your account stays active during review. Our target is 30 days, subject to unresolved obligations. To withdraw a pending request, use Withdraw request before processing.",
    [],
  ],
};
export default function Controls() {
  const { page, post, targetType, targetId } = useLocalSearchParams<{
      page: string;
      post?: string;
      targetType?: string;
      targetId?: string;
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
          if (page === "Request deletion") {
            const {data,error}=await supabase.rpc("deletion_status");
            if(error)throw error;
            if(live)done(Boolean(data));
          }
          if (page === "Blocked users") {
            const { data, error } = await supabase
              .from("member_blocks")
              .select(
                "blocked_id,person:profiles!member_blocks_blocked_id_fkey(username,full_name,avatar_url)",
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
      } else if(label==="Withdraw request"){
        const {error}=await supabase.rpc("cancel_deletion");
        if(error)throw error;
        done(false);
      } else if (label === "Submit") {
        const deletion = page === "Request deletion";
        const legacyProfile = post?.startsWith("Profile ");
        const reference = targetId || (legacyProfile ? post?.slice(8) : post);
        const kind = targetType || (legacyProfile ? "profile" : "post");
        if (!deletion && (targetType || reference) && (!reference || !["profile","story","comment","video","post","product","service"].includes(kind))) throw Error("Open the item again to report it.");
        const { error } = await supabase.from("member_requests").insert({
          ...(!deletion && reference ? {target_type: kind, target_id: reference} : {}),
          kind: deletion ? "deletion" : "problem",
          details: deletion
            ? "Account deletion requested"
            : details.trim().slice(0,2000),
        });
        if (error) throw error;
        done(true);
      } else if(label==="Account safety & restrictions")router.push("/profile/safety" as never);else if (label === "Edit profile") router.push("/profile/edit");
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
    <ProfileDetailShell title={page} eyebrow="BRELAP" subtitle={copy}>
      {page === "Security center" && (
        <View style={{ alignItems: "center" }}>
          <StudioArt name="alerts" size={184} />
        </View>
      )}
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
            {r.person?.avatar_url ? (
              <Image
                source={{ uri: r.person.avatar_url }}
                style={{ width: 44, height: 44, borderRadius: 22 }}
              />
            ) : (
              <FilledIcon name="person-circle" size={44} />
            )}
            <Text style={[s.body, { flex: 1 }]}>
              {r.person?.full_name || r.person?.username || "Member"}
            </Text>
            <Pressable onPress={() => act("Unblock", r.blocked_id)}>
              <Text style={s.link}>Unblock</Text>
            </Pressable>
          </View>
        ))}
      {page === "Login devices / active sessions" &&
        [true, false].map((current) => {
          const group = rows.filter((r) => !!r.current_device === current);
          if (!group.length) return null;
          return (
            <View key={String(current)} style={{ gap: 6, marginBottom: 14 }}>
              <Text
                style={{
                  fontFamily: "JakartaBold",
                  fontSize: 16,
                  paddingVertical: 8,
                }}
              >
                {current ? "Current device" : "Other devices"}
              </Text>
              {group.map((r, i) => (
                <View key={i} style={s.row}>
                  <FilledIcon
                    name={
                      /windows|macintosh|linux x/i.test(r.device)
                        ? "desktop"
                        : "phone-portrait"
                    }
                    size={24}
                    color={colors.ink}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontFamily: "JakartaBold", fontSize: 15 }}>
                      {r.device || "Unknown device"}
                    </Text>
                    <Text style={s.small}>
                      {new Date(r.last_seen).toLocaleString()}
                    </Text>
                    <Text style={s.small} selectable>
                      {r.ip_address || "IP unavailable"}
                    </Text>
                  </View>
                  {current && (
                    <FilledIcon name="checkmark-circle" color={colors.blue} />
                  )}
                </View>
              ))}
            </View>
          );
        })}
      {page === "Two-factor authentication" && !busy && !error && (
        <Authenticator />
      )}
      {links.map((l) => (
        <Pressable key={l} style={s.row} onPress={() => act(l)}>
          <FilledIcon
            name={
              l.includes("devices")
                ? "phone-portrait"
                : l.includes("password")
                  ? "key"
                  : l.includes("factor")
                    ? "shield-checkmark"
                    : l.includes("Blocked")
                      ? "person-remove"
                      : "document-text"
            }
            size={20}
          />
          <Text style={[s.link, { flex: 1, color: colors.ink }]}>{l}</Text>
          <FilledIcon name="chevron-forward" size={16} color={colors.muted} />
        </Pressable>
      ))}
      {["Request deletion", "Report a problem"].includes(page) &&
        (sent ? (
          <View><Text style={s.body}>{page==="Request deletion"?"Deletion requested · Pending review":"Report sent to support"}</Text>
          {page==="Request deletion"&&<Pressable disabled={busy} style={s.row} onPress={()=>act("Withdraw request")}><Text style={s.link}>Withdraw request</Text></Pressable>}</View>
        ) : (
          <>
            {page === "Report a problem" && (
              <TextInput
                multiline
                maxLength={2000}
                placeholder={targetType ? "What happened with this "+targetType+"?" : "What happened?"}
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
    minHeight: 54,
    backgroundColor: "white",
    paddingHorizontal: 13,
    borderRadius: 12,
    gap: 12,
    marginBottom: 3,
    paddingVertical: 14,
    borderBottomWidth: 0,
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
  small: { fontFamily: "JakartaSemi", fontSize: 14, color: "#454c59" },
  link: { fontSize: 15, fontFamily: "JakartaSemi", color: colors.blue },
});
