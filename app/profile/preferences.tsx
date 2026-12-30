import { FilledIcon } from "../../components/FilledIcon";
import { StudioArt } from "../../components/StudioArt";
import { View, Text, Switch, StyleSheet, Linking, Alert } from "react-native";
import { useState, useCallback } from "react";
import { useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { ProfileDetailShell } from "../../components/ProfileDetailShell";
import { Pressable } from "../../components/TouchFeedback";
import { Check, ChevronRight } from "../../components/StudioIcons";
import { usePreferences, changePreference } from "../../data/localPreferences";
import { ChatWallpaper } from "../../components/ChatWallpaper";
import { colors } from "../../constants/theme";
import { useAuth } from "../../data/AuthContext";
import { supabase } from "../../supabase";
import { Camera } from "expo-camera";
import { getForegroundPermissionsAsync } from "expo-location";
import { getRecordingPermissionsAsync } from "expo-audio";
import { getMediaLibraryPermissionsAsync } from "expo-image-picker";
export default function Preferences() {
  const { session } = useAuth(),
    router = useRouter(),
    { page } = useLocalSearchParams<{ page: string }>(),
    p = usePreferences();
  const [info, set] = useState<any>({});
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function read() {
        if (page === "Sign-in history") {
          const { data, error } = await supabase.rpc("signin_activity");
          if (error) throw error;
          if (active) set({ records: data });
        }
        if (page === "Permissions") {
          const names = ["Camera", "Location", "Microphone", "Photo library"];
          const result = await Promise.allSettled([
            Camera.getCameraPermissionsAsync(),
            getForegroundPermissionsAsync(),
            getRecordingPermissionsAsync(),
            getMediaLibraryPermissionsAsync(),
          ]);
          if (active)
            set(
              Object.fromEntries(
                names.map((k, i) => {
                  const r = result[i];
                  return [
                    k,
                    r.status === "fulfilled"
                      ? (r.value as any).accessPrivileges === "limited"
                        ? "Limited"
                        : r.value.status
                      : "Unavailable",
                  ];
                }),
              ),
            );
        }
        if (page === "Security checkup") {
          const [f, d] = await Promise.all([
            supabase.auth.mfa.listFactors(),
            supabase.rpc("fixora_sessions"),
          ]);
          if (active)
            set({
              sessions: d.error ? "Unavailable" : d.data?.length,
              factors: f.error
                ? "Unavailable"
                : f.data?.totp.length
                  ? "On"
                  : "Off",
            });
        }
      }
      read().catch(() => Alert.alert("Could not check access"));
      return () => {
        active = false;
      };
    }, [page]),
  );
  const toggle = (k: Exclude<keyof typeof p, "wallpaper">, title: string) => (
    <View style={s.row}>
      <Text style={s.label}>{title}</Text>
      <Switch
        accessibilityLabel={title}
        trackColor={{ true: colors.blue }}
        value={p[k]}
        onValueChange={(v) => changePreference(k, v)}
      />
    </View>
  );
  const link = (title: string, detail: string, action: () => void) => (
    <Pressable key={title} onPress={action} style={s.row}>
      <FilledIcon
        size={21}
        color={
          detail === "On" || detail === "Verified" || detail === "granted"
            ? "#07936e"
            : colors.ink
        }
        name={
          detail === "On" || detail === "Verified" || detail === "granted"
            ? "checkmark-circle"
            : title === "Camera"
              ? "camera"
              : title === "Microphone"
                ? "mic"
                : title === "Photo library"
                  ? "images"
                  : title === "Location"
                    ? "location"
                    : title.includes("devices")
                      ? "phone-portrait"
                      : title === "Password"
                        ? "key"
                        : title === "Email"
                          ? "mail"
                          : title === "Sign-in history"
                            ? "time"
                            : "shield-checkmark"
        }
      />
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={[s.label, { flex: 0 }]}>{title}</Text>
        <Text style={s.note}>{detail}</Text>
      </View>
      <ChevronRight size={18} color={colors.muted} />
    </Pressable>
  );
  const controls = (page: string) =>
    router.push({ pathname: "/profile/controls", params: { page } });
  const open = (page: string) =>
    router.push({ pathname: "/profile/preferences", params: { page } });
  return (
    <ProfileDetailShell
      eyebrow="BRELAP"
      title={page}
      subtitle={
        page === "In-app alerts"
          ? "Choose which banners appear on this phone. Community activity must be enabled. Your notification history stays intact."
          : page === "Permissions"
            ? "Tap a permission to review access in your phone settings."
            : "Settings for this account"
      }
    >
      {session && (
        <View style={{ gap: 8 }}>
          {page === "Account" && (
            <>
              {link("Account information", "Email, phone and region", () =>
                open("Account information"),
              )}
              {link("Password", "Reset password", () =>
                router.push("/forgot-password"),
              )}
              {link("Verification", "Apply as a repairer or vendor", () =>
                router.push("/profile/join"),
              )}
              {link("Business suite", "Tools for your business", () =>
                router.push("/studio?page=Business%20suite" as never),
              )}
              {link(
                "Data and account controls",
                "Export data or request deletion",
                () => controls("Data & account controls"),
              )}
            </>
          )}
          {page === "Account information" && (
            <>
              {link(
                "Email",
                session.user.email?.replace(/^(.).+(@.*)$/, "$1••••$2") ||
                  "Unavailable",
                () => router.push("/profile/edit"),
              )}
              <View style={s.row}>
                <Text style={s.label}>Phone number</Text>
                <Text style={s.note}>
                  {session.user.phone
                    ? "•••• " + session.user.phone.slice(-4)
                    : "Not linked"}
                </Text>
              </View>
              <View style={s.row}>
                <Text style={s.label}>Account region</Text>
                <Text style={s.note}>
                  {session.user.user_metadata?.country || "Unavailable"}
                </Text>
              </View>
              {link("Edit profile", "Name, photo and location", () =>
                router.push("/profile/edit"),
              )}
            </>
          )}
          {page === "In-app alerts" && (
            <>
              {toggle("like", "Likes")}
              {toggle("comment", "Comments")}
              {toggle("reply", "Replies")}
              {toggle("follow", "New followers")}
              {toggle("repost", "Reposts")}
              {toggle("live", "Live broadcasts")}
              {toggle("quiet", "Quiet hours · 10 pm to 7 am")}
            </>
          )}
          {page === "Display and playback" && (
            <>
              {toggle("autoplay", "Play feed videos automatically")}
              {toggle("preview", "Show message previews in Chats")}
              {link("Chat wallpaper", "Choose a color and pattern", () =>
                open("Chat wallpaper"),
              )}
            </>
          )}
          {page === "Chat wallpaper" && (
            <>
              <View
                style={{
                  height: 248,
                  borderRadius: 22,
                  overflow: "hidden",
                  justifyContent: "center",
                  padding: 18,
                  gap: 12,
                }}
              >
                <ChatWallpaper />
                <Text style={s.bubble}>How is my repair going?</Text>
                <Text
                  style={[
                    s.bubble,
                    {
                      backgroundColor: colors.blue,
                      color: "white",
                      alignSelf: "flex-end",
                    },
                  ]}
                >
                  Ready for pickup!
                </Text>
              </View>
              <View style={[s.row, { justifyContent: "space-around" }]}>
                {[
                  "#f6f1e8",
                  "#e6f0ff",
                  "#e2f6eb",
                  "#f4eaff",
                  "#e7eaef",
                  "#202940",
                ].map((x) => (
                  <Pressable
                    accessibilityLabel={"Wallpaper " + x}
                    key={x}
                    style={{
                      alignItems: "center",
                      justifyContent: "center",
                      height: 38,
                      width: 38,
                      borderRadius: 19,
                      backgroundColor: x,
                    }}
                    onPress={() => changePreference("wallpaper", x)}
                  >
                    {x === p.wallpaper && (
                      <Check
                        size={18}
                        color={x === "#202940" ? "white" : colors.ink}
                      />
                    )}
                  </Pressable>
                ))}
              </View>
              {toggle("pattern", "Show Brelap pattern")}
            </>
          )}
          {page === "Permissions" &&
            Object.entries(info).map(([k, v]) =>
              link(k, String(v), () => Linking.openSettings()),
            )}
          {page === "Sign-in history" && (
            <>
              <Text style={s.note}>
                The latest 30 Brelap sign-ins recorded from this update.
                Addresses are those seen by the sign-in service and may reflect
                a network proxy.
              </Text>
              {info.records?.map((r: any) => (
                <View
                  key={r.signed_in}
                  style={{
                    padding: 15,
                    gap: 4,
                    borderRadius: 16,
                    backgroundColor: "#f4f7fb",
                  }}
                >
                  <Text style={{ fontFamily: "JakartaBold" }}>{r.device}</Text>
                  <Text style={s.note}>
                    {new Date(r.signed_in).toLocaleString()}
                  </Text>
                  <Text selectable style={s.note}>
                    {r.ip_address || "IP unavailable"} ·{" "}
                    {r.current_device
                      ? "This phone"
                      : r.active
                        ? "Active"
                        : "Ended"}
                  </Text>
                </View>
              ))}
              {link("Manage sessions", "Sign out other devices", () =>
                controls("Login devices / active sessions"),
              )}
            </>
          )}
          {page === "Security checkup" && (
            <>
              <View style={{ alignItems: "center", gap: 9, paddingBottom: 16 }}>
                <StudioArt name="alerts" size={175} />
                <Text style={{ fontFamily: "JakartaBold", fontSize: 21 }}>
                  Security checkup
                </Text>
                <Text style={s.note}>
                  Review your sign-in and recovery options.
                </Text>
              </View>
              {link("Sign-in history", "Review recent sessions", () =>
                open("Sign-in history"),
              )}
              {link(
                "Email",
                session.user.email_confirmed_at
                  ? "Verified"
                  : "Review your email",
                () => router.push("/profile/edit"),
              )}
              {link("Authenticator app", info.factors || "Checking…", () =>
                controls("Two-factor authentication"),
              )}
              {link(
                "Signed-in devices",
                info.sessions == null ? "Checking…" : String(info.sessions),
                () => controls("Login devices / active sessions"),
              )}
              {link(
                "Permissions",
                "Camera, photos, location and microphone",
                () => open("Permissions"),
              )}
              {link("Password", "Reset by email", () =>
                router.push("/forgot-password"),
              )}
            </>
          )}
        </View>
      )}
    </ProfileDetailShell>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    minHeight: 60,
    gap: 10,
    borderRadius: 16,
    backgroundColor: "white",
  },
  label: {
    flex: 1,
    color: colors.ink,
    fontFamily: "JakartaSemi",
    fontSize: 15,
  },
  note: { fontFamily: "JakartaSemi", fontSize: 15, color: "#454c59" },
  bubble: {
    padding: 12,
    backgroundColor: "white",
    borderRadius: 15,
    alignSelf: "flex-start",
  },
});
