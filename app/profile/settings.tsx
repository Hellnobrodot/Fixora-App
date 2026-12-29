import {Dialog as Alert} from "../../components/Dialogs"
import Storage from "@react-native-async-storage/async-storage";
import {soundKey} from "../../data/chatSound";
import {ReelSaving} from "../../components/ReelSaving"
import {LiveRooms} from "../../components/LiveRooms"
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Pressable } from "../../components/TouchFeedback";
import {  StyleSheet, Switch, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { colors } from "../../constants/theme";
import {
  DetailSection,
  ProfileDetailShell,
} from "../../components/ProfileDetailShell";
import { useAuth } from "../../data/AuthContext";
import { getMySettings, saveUserSettings } from "../../data/fixoraRepository";

type ToggleKey = "push" | "tips" | "location" | "activity" | "messages";
export default function Settings() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [sound,setSound]=useState(true);
  const key=soundKey(session?.user.id||"");
  useEffect(()=>{let live=true;Storage.getItem(key).then(v=>{if(live)setSound(v!=="off")}).catch(()=>{});return ()=>{live=false}},[key]);
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>({
    push: true,
    tips: true,
    location: true,
    activity: true,
    messages: true,
  });
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState("");
  const [pending, lock] = useState(false);
  useEffect(() => {
    let mounted = true;
    if (!session) {
      setSettingsLoading(false);
      return;
    }
    getMySettings()
      .then((row) => {
        if (!mounted) return;
        if (row)
          setToggles((current) => ({
            ...current,
            push: Boolean(row.repair_updates),
            messages: row.message_notifications !== false,
            activity: row.commerce_notifications !== false,
            tips: Boolean(row.community_notifications),
            location: Boolean(row.nearby_recommendations),
          }));
      })
      .catch((error) => {
        if (mounted)
          setSettingsError(
            error instanceof Error ? error.message : "Could not load settings.",
          );
      })
      .finally(() => {
        if (mounted) setSettingsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [session?.user.id]);
  const setToggle = async (key: ToggleKey) => {
    if (!session) return router.push("/sign-in");
    if (settingsLoading || pending) return;
    lock(true);
    const next = !toggles[key];
    setToggles((current) => ({ ...current, [key]: next }));
    setSettingsError("");
    try {
      await saveUserSettings(
        key === "messages"
          ? { message_notifications: next }
          : key === "activity"
            ? { commerce_notifications: next }
            : key === "push"
              ? { repair_updates: next }
              : key === "tips"
                ? { community_notifications: next }
                : { nearby_recommendations: next },
      );
    } catch (error) {
      setToggles((current) => ({ ...current, [key]: !next }));
      setSettingsError(
        error instanceof Error
          ? error.message
          : "Could not save this preference.",
      );
    } finally {
      lock(false);
    }
  };
  const open = (page: string) =>
    router.push({ pathname: "/profile/controls", params: { page } });
  const prefs=(page:string)=>router.push({pathname:"/profile/preferences",params:{page}});const deleteAccount = () => open("Request deletion");
  return (
    <ProfileDetailShell
      title="Settings and privacy"
      eyebrow="YOUR PREFERENCES"
      subtitle="Manage alerts, privacy and account access."
    >
      <DetailSection title="Activity">
        <SettingRow icon="time-outline" label="Activity center" meta="Watch history, comments and likes" onPress={()=>router.push("/studio?page=Activity%20center" as never)}/>
        <SettingRow icon="shield-checkmark-outline" label="Security and permissions" meta="Devices, verification and phone permissions" onPress={()=>router.push("/studio?page=Security%20and%20permissions" as never)}/>
      </DetailSection>
      <DetailSection title="Content and display"><SettingRow icon="options-outline" label="Display and playback" meta="Video autoplay, chat previews and wallpaper" onPress={()=>prefs("Display and playback")}/></DetailSection>
<DetailSection title="Notifications"><SettingRow icon="options-outline" label="In-app alerts" meta="Likes, followers, Live and quiet hours" onPress={()=>prefs("In-app alerts")}/>
        <ToggleRow icon="volume-medium" label="Message sent sound" meta="Play a soft pop after sending a message on this device." value={sound} disabled={!session} onPress={()=>{setSound(!sound);Storage.setItem(key,sound?"off":"on").catch(()=>{setSound(sound);Alert.alert("Could not save sound setting")})}}/>
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="chatbubble"
          label="Messages"
          meta="New conversations and replies"
          value={toggles.messages}
          onPress={() => setToggle("messages")}
        />
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="options-outline"
          label="Repair updates"
          meta="Repairs and delivery status"
          value={toggles.push}
          onPress={() => setToggle("push")}
        />
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="sparkles-outline"
          label="Community activity"
          meta="Likes, follows, comments and reposts"
          value={toggles.tips}
          onPress={() => setToggle("tips")}
        />
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="megaphone-outline"
          label="Product updates"
          meta="Sales, bids and order changes"
          value={toggles.activity}
          onPress={() => setToggle("activity")}
        />
      </DetailSection>
      <DetailSection title="Privacy & security"><SettingRow icon="shield-checkmark-outline" label="Security checkup" meta="Review your account protection" onPress={()=>prefs("Security checkup")}/><SettingRow icon="options-outline" label="Permissions" meta="Review device access" onPress={()=>prefs("Permissions")}/><LiveRooms settings/><ReelSaving/>
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="location-outline"
          label="Nearby recommendations"
          meta="Prioritize repairers near your profile location"
          value={toggles.location}
          onPress={() => setToggle("location")}
        />
        <SettingRow
          icon="shield-checkmark-outline"
          label="Privacy center"
          onPress={() => open("Privacy center")}
        />
        <SettingRow
          icon="lock-closed-outline"
          label="Security center"
          onPress={() => open("Security center")}
        />
        <SettingRow
          icon="phone-portrait-outline"
          label="Login devices / active sessions"
          onPress={() => open("Login devices / active sessions")}
        />
        <SettingRow
          icon="key-outline"
          label="Two-factor authentication"
          onPress={() => open("Two-factor authentication")}
        />
        <SettingRow
          icon="person-remove-outline"
          label="Blocked users"
          onPress={() => open("Blocked users")}
        />
      </DetailSection>
      <DetailSection title="Account"><SettingRow icon="archive" label="Manage posts" meta="Scheduled, archived and trashed posts" onPress={()=>router.push("/profile/manage-posts")}/>
        <SettingRow
          icon="person-outline"
          label="Edit profile"
          meta={session?.user.email}
          onPress={() => router.push("/profile/edit")}
        />
        <SettingRow
          icon="server-outline"
          label="Data & account controls"
          onPress={() => open("Data & account controls")}
        />
        <Pressable onPress={deleteAccount} style={s.dangerRow}>
          <View style={s.dangerIcon}>
            <Ionicons name="trash-outline" size={18} color={"#D74747"} />
          </View>
          <View style={s.copy}>
            <Text style={s.dangerLabel}>Delete account</Text>
            <Text style={s.meta}>Request removal of your Fixora account</Text>
          </View>
        </Pressable>
      </DetailSection>
      <DetailSection title="About Fixora">
        <SettingRow
          icon="document-text-outline"
          label="Terms"
          onPress={() => open("Terms")}
        />
        <SettingRow
          icon="eye-outline"
          label="Privacy policy"
          onPress={() => open("Privacy policy")}
        />
        <SettingRow
          icon="people-outline"
          label="Community guidelines"
          onPress={() => open("Community guidelines")}
        />
        <SettingRow
          icon="flag-outline"
          label="Report a problem"
          onPress={() => open("Report a problem")}
        />
      </DetailSection>
      {settingsLoading && (
        <Text style={s.meta}>Loading saved preferences…</Text>
      )}
      {!settingsLoading && !session && (
        <Pressable
          onPress={() => router.push("/sign-in" as never)}
          style={s.authLink}
        >
          <Text style={s.label}>Sign in to sync preferences</Text>
        </Pressable>
      )}
      {!!settingsError && (
        <Text accessibilityRole="alert" style={s.error}>
          {settingsError}
        </Text>
      )}
      {session && (
        <Pressable
          onPress={async () => {
            try {
              await signOut();
              router.replace("/sign-in" as never);
            } catch (error) {
              Alert.alert(
                "Sign out failed",
                error instanceof Error ? error.message : "Please try again.",
              );
            }
          }}
          style={s.authLink}
        >
          <Text style={[s.label, { color: "#D74747" }]}>Sign out</Text>
          <Ionicons name="log-out-outline" size={18} color="#D74747" />
        </Pressable>
      )}
    </ProfileDetailShell>
  );
}

function ToggleRow({
  icon,
  label,
  meta,
  value,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  meta: string;
  value: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[s.row, disabled && { opacity: 0.94 }]}
    >
      <View style={[s.icon, value && s.iconActive]}>
        <Ionicons
          name={icon}
          size={18}
          color={value ? colors.blue : colors.ink}
        />
      </View>
      <View style={s.copy}>
        <Text style={s.label}>{label}</Text>
        <Text style={s.meta}>{meta}</Text>
      </View>
      <Switch
        disabled={disabled}
        value={value}
        onValueChange={onPress}
        trackColor={{ false: colors.line, true: colors.blue }}
        thumbColor="#fff"
      />
    </Pressable>
  );
}
function SettingRow({
  icon,
  label,
  meta,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  meta?: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={s.row}>
      <View style={s.icon}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <View style={s.copy}>
        <Text style={s.label}>{label}</Text>
        {meta && <Text style={s.meta}>{meta}</Text>}
      </View>
    </Pressable>
  );
}
const s = StyleSheet.create({
  row: {
    minHeight: 67,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  iconActive: { backgroundColor: colors.soft },
  copy: { flex: 1 },
  label: { color: colors.ink, fontSize: 16, fontFamily: "JakartaBold" },
  meta: {
    color: colors.muted,
    fontSize: 14,
    fontFamily: "JakartaSemi",
    lineHeight: 21,
    marginTop: 4,
  },
  error: { color: "#D74747", fontSize: 14, marginTop: 10 },
  authLink: {
    minHeight: 55,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dangerRow: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  dangerIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  dangerLabel: { color: "#D74747", fontSize: 16, fontFamily: "JakartaBold" },
  infoCard: {
    marginTop: 18,
    padding: 15,
    borderRadius: 18,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  infoTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  infoIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 12,
  },
  infoCopy: { color: colors.muted, fontSize: 14, lineHeight: 18, marginTop: 5 },
  done: {
    alignSelf: "flex-start",
    marginTop: 12,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: colors.blue,
  },
  doneText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
