import {Switch} from "../../components/GlassSwitch";
import { supabase } from "../../supabase";
import { InboxPrivacy } from "../../components/InboxControls";
import * as Updates from "expo-updates";
import {Linking, Platform} from "react-native";
import {requestNotificationAccess} from "../../data/notificationAccess";
import {nativePush,registerPush} from "../../data/push";
import { Dialog as Alert } from "../../components/Dialogs";
import Storage from "@react-native-async-storage/async-storage";
import { soundKey } from "../../data/chatSound";
import { ReelSaving } from "../../components/ReelSaving";
import { LiveRooms } from "../../components/LiveRooms";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { Pressable } from "../../components/TouchFeedback";
import { Modal, StyleSheet,  Text, View } from "react-native";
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
  const [checkingPhone, setCheckingPhone] = useState(false);
  async function checkPhone(){
    if (checkingPhone || !session) return;
    setCheckingPhone(true);
    const settings = [
      {text:"Close",style:"cancel" as const},
      {text:"Open settings",onPress:()=>{void Linking.openSettings()}}
    ];
    try {
      const api=nativePush();
      if(!api)return Alert.alert("Notifications unavailable","This installation is missing push support.");
      if(!await requestNotificationAccess(api))
        return Alert.alert("Notifications are off","Allow Brelap notifications in your phone settings.",settings);
      const registered=await registerPush(session.user.id);
      if(!registered)throw Error();
      if(Platform.OS==="android"){
        const channels=await api.getNotificationChannelsAsync();
        const voice=channels?.find(c=>c.id==="brelap-voice-v2") ?? channels?.find(c=>c.id==="incoming-calls");
        const activity=channels?.find(c=>c.id==="activity");
        if(voice && voice.importance < api.AndroidImportance.DEFAULT)
          return Alert.alert("Call alerts are quiet","This phone is registered. Check call sound and vibration in Settings.",settings);
        if(activity?.importance===api.AndroidImportance.NONE)
          return Alert.alert("Activity alerts are off","This phone is registered. Enable Brelap activity in Settings.",settings);
      }
      Alert.alert("Phone registered","Notifications are allowed and Brelap saved this phone for alerts.",settings);
    } catch {
      Alert.alert("Registration incomplete","Brelap couldn’t confirm notification access and registration. Check your connection and retry.",[
        {text:"Close",style:"cancel"},{text:"Retry",onPress:()=>void checkPhone()}
      ]);
    } finally {setCheckingPhone(false)}
  }
  const [mail, setMail] = useState<{ updates: boolean; promotions: boolean }>(),
    [savingMail, busyMail] = useState(false);
  useEffect(() => {
    let active = true;
    setMail(undefined);
    if (session)
      supabase
        .from("email_choices")
        .select("updates,promotions")
        .eq("member", session.user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (active && !error)
            setMail(data || { updates: true, promotions: false });
        });
    return () => {
      active = false;
    };
  }, [session?.user.id]);
  async function toggleMail(key: "updates" | "promotions") {
    if (!session || !mail || savingMail) return;
    busyMail(true);
    const { data, error } = await supabase
      .from("email_choices")
      .upsert({ member: session.user.id, [key]: !mail[key] })
      .select("updates,promotions")
      .single();
    busyMail(false);
    if (error) Alert.alert("Could not update email preferences", error.message);
    else setMail(data);
  }
  const [confirm, showConfirm] = useState(false);
  const [sound, setSound] = useState(true);
  const key = soundKey(session?.user.id || "");
  useEffect(() => {
    let live = true;
    Storage.getItem(key)
      .then((v) => {
        if (live) setSound(v !== "off");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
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
  const prefs = (page: string) =>
    router.push({ pathname: "/profile/preferences", params: { page } });
  const deleteAccount = () => open("Request deletion");
  return (
    <ProfileDetailShell
      title="Settings and privacy"
      eyebrow="YOUR PREFERENCES"
      subtitle="Manage alerts, privacy and account access."
    >
      <SettingsGroup title="Activity">
        <SettingRow
          icon="time-outline"
          label="Activity center"
          meta="Watch history, comments and likes"
          onPress={() => router.push("/studio?page=Activity%20center" as never)}
        />
        <SettingRow
          icon="shield-checkmark-outline"
          label="Security and permissions"
          meta="Devices, verification and phone permissions"
          onPress={() =>
            router.push("/studio?page=Security%20and%20permissions" as never)
          }
        />
      </SettingsGroup>
      <SettingsGroup title="Content and display">
        <SettingRow
          icon="options-outline"
          label="Display and playback"
          meta="Video autoplay, chat previews and wallpaper"
          onPress={() => prefs("Display and playback")}
        />
      </SettingsGroup>
      <SettingsGroup title="Notifications">
        {!!session && Platform.OS!=="web" && <SettingRow
          icon="notifications-outline"
          label="Phone notifications"
          meta={checkingPhone ? "Checking this phone…" : "Check permissions and register this phone for alerts"}
          onPress={()=>void checkPhone()}
        />}
        <SettingRow
          icon="options-outline"
          label="In-app alerts"
          meta="Likes, followers, Live and quiet hours"
          onPress={() => prefs("In-app alerts")}
        />
        <ToggleRow
          icon="mail"
          label="Email updates"
          meta="Listings, orders, repairs and courses. Security and payment notices stay on."
          value={!!mail?.updates}
          disabled={!mail || savingMail}
          onPress={() => toggleMail("updates")}
        />
        <ToggleRow
          icon="megaphone"
          label="Newsletters and deal alerts"
          meta="Email and in-app deals based on recent searches and longer product views. Includes saved price alerts and newsletters."
          value={!!mail?.promotions}
          disabled={!mail || savingMail}
          onPress={() => toggleMail("promotions")}
        />
        <ToggleRow
          icon="volume-medium"
          label="Message sent sound"
          meta="Play a soft pop after sending a message on this device."
          value={sound}
          disabled={!session}
          onPress={() => {
            setSound(!sound);
            Storage.setItem(key, sound ? "off" : "on").catch(() => {
              setSound(sound);
              Alert.alert("Could not save sound setting");
            });
          }}
        />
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
      </SettingsGroup>
      {session && (
        <SettingsGroup title="Messages and calls">
          <InboxPrivacy key={session.user.id} uid={session.user.id} />
        </SettingsGroup>
      )}
      <SettingsGroup title="Rewards">
        <SettingRow icon="gift-outline" label="Refer and earn" onPress={()=>router.push("/refer" as never)}/>
      </SettingsGroup>
      <SettingsGroup title="Privacy & security">
        <SettingRow
          icon="shield-checkmark-outline"
          label="Content preferences" onPress={()=>open("Content preferences")} />
        <SettingRow icon="shield-outline" label="Security checkup"
          meta="Review your account protection"
          onPress={() => prefs("Security checkup")}
        />
        <SettingRow
          icon="options-outline"
          label="Permissions"
          meta="Review device access"
          onPress={() => prefs("Permissions")}
        />
        <LiveRooms settings />
        <ReelSaving />
        <ToggleRow
          disabled={pending || settingsLoading}
          icon="location-outline"
          label="Nearby recommendations"
          meta="Use your phone location to show nearby repairers"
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
      </SettingsGroup>
      <SettingsGroup title="Account">
        <SettingRow
          icon="person"
          label="Account"
          meta="Account information, password and verification"
          onPress={() => prefs("Account")}
        />
        <SettingRow
          icon="archive"
          label="Manage posts"
          meta="Scheduled, archived and trashed posts"
          onPress={() => router.push("/profile/manage-posts")}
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
            <Text style={s.meta}>Request removal of your Brelap account</Text>
          </View>
        </Pressable>
      </SettingsGroup>
      <SettingsGroup title="About Brelap">
        <SettingRow
          icon="document-text-outline"
          label="Terms"
          onPress={() => open("Terms")}
        />
        <SettingRow
          icon="shield-checkmark-outline"
          label="Account safety & restrictions"
          onPress={() => router.push("/profile/safety" as never)}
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
          icon="headset-outline" label="Brelap Support" onPress={()=>router.push("/profile/help")} />
        <SettingRow icon="flag-outline"
          label="Report a problem"
          onPress={() => open("Report a problem")}
        />
      </SettingsGroup>
      <SettingRow
        icon="refresh-outline"
        label={
          "Check for updates · " + (Updates.updateId?.slice(0, 8) || "Built-in")
        }
        onPress={async () => {
          try {
            if (!Updates.isEnabled)
              return Alert.alert("Updates unavailable in this build");
            const check = await Updates.checkForUpdateAsync();
            if (!check.isAvailable)
              return Alert.alert("Your build is up to date");
            await Updates.fetchUpdateAsync();
            Alert.alert(
              "Update ready",
              "Restart Brelap to apply changes.",
              [
                { text: "Later" },
                { text: "Restart", onPress: () => void Updates.reloadAsync() },
              ],
            );
          } catch {
            Alert.alert(
              "Could not check for updates",
              "Check your connection and try again.",
            );
          }
        }}
      />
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
        <View style={{ marginTop: 12 }}>
          <Pressable
            onPress={() => showConfirm(true)}
            style={[
              s.authLink,
              {
                paddingHorizontal: 16,
                backgroundColor: "white",
                borderRadius: 12,
              },
            ]}
          >
            <Text style={s.label}>Log out</Text>
            <Ionicons name="log-out" size={19} />
          </Pressable>
          <Modal
            transparent
            visible={confirm}
            animationType="slide"
            onRequestClose={() => showConfirm(false)}
          >
            <View style={{ flex: 1, justifyContent: "flex-end" }}>
              <Pressable
                style={[StyleSheet.absoluteFill, { backgroundColor: "#0007" }]}
                onPress={() => showConfirm(false)}
              />
              <View
                style={{
                  backgroundColor: "white",
                  borderTopLeftRadius: 24,
                  borderTopRightRadius: 24,
                  paddingBottom: 36,
                  paddingHorizontal: 18,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 4,
                    borderRadius: 4,
                    alignSelf: "center",
                    marginTop: 9,
                    backgroundColor: "#c9ccd4",
                  }}
                />
                <Text
                  style={{
                    textAlign: "center",
                    padding: 22,
                    fontFamily: "JakartaBold",
                    fontSize: 17,
                  }}
                >
                  Log out of Brelap?
                </Text>
                <Pressable
                  onPress={async () => {
                    showConfirm(false);
                    try {
                      await signOut();
                      router.replace("/sign-in" as never);
                    } catch (error) {
                      Alert.alert(
                        "Sign out failed",
                        error instanceof Error
                          ? error.message
                          : "Please try again.",
                      );
                    }
                  }}
                  style={{
                    padding: 16,
                    alignItems: "center",
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.line,
                  }}
                >
                  <Text style={[s.label, { color: colors.blue }]}>Log out</Text>
                </Pressable>
                <Pressable
                  onPress={() => showConfirm(false)}
                  style={{ padding: 16, alignItems: "center" }}
                >
                  <Text style={s.label}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          </Modal>
        </View>
      )}
    </ProfileDetailShell>
  );
}

function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        backgroundColor: "white",
        marginTop: 10,
        paddingHorizontal: 15,
        paddingTop: 14,
        paddingBottom: 5,
        borderRadius: 13,
      }}
    >
      <Text
        style={{
          color: "#454c59",
          fontFamily: "JakartaSemi",
          fontSize: 14,
          marginBottom: 4,
        }}
      >
        {title}
      </Text>
      {children}
    </View>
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
      <Ionicons name="chevron-forward" color="#9296a2" size={16} />
    </Pressable>
  );
}
const s = StyleSheet.create({
  row: {
    minHeight: 53,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  icon: {
    width: 24,
    height: 26,
    borderRadius: 13,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  iconActive: { backgroundColor: "transparent" },
  copy: { flex: 1 },
  label: { color: colors.ink, fontSize: 15, fontFamily: "JakartaSemi" },
  meta: {
    color: "#454c59",
    fontSize: 14,
    fontFamily: "JakartaSemi",
    lineHeight: 20,
    marginTop: 4,
  },
  error: { color: "#D74747", fontSize: 15, marginTop: 10 },
  authLink: {
    minHeight: 55,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dangerRow: {
    minHeight: 53,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  dangerIcon: {
    width: 24,
    height: 26,
    borderRadius: 13,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  dangerLabel: { color: "#D74747", fontSize: 15, fontFamily: "JakartaSemi" },
  infoCard: {
    marginTop: 18,
    padding: 15,
    borderRadius: 18,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.line,
  },
  infoTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  infoIcon: {
    width: 24,
    height: 26,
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
  infoCopy: { color: "#454c59", fontSize: 15, lineHeight: 20, marginTop: 5 },
  done: {
    alignSelf: "flex-start",
    marginTop: 12,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: colors.blue,
  },
  doneText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
