import React, { useState } from "react";
import { View, Text, Modal, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { Pressable, ScrollView } from "./TouchFeedback";
import { Authenticator } from "./Verification";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
const security = "Security center",
  two = "Two-factor authentication",
  devices = "Login devices / active sessions",
  trusted = "Trusted devices",
  add = "Trust a device",
  alerts = "Security alerts",
  auth = "Authenticator app";
export const securityPages = [
  security,
  two,
  devices,
  trusted,
  add,
  alerts,
  auth,
  "Email",
];
export const blue = "#1564ed",
  muted = "#676b74";
export function Screen({
  title,
  children,
  foot,
  back,
}: {
  title: string;
  children: React.ReactNode;
  foot?: React.ReactNode;
  back?: () => void;
}) {
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f6f6f7" }}>
      <Pressable
        accessibilityLabel="Back"
        onPress={back || (() => router.back())}
        style={{ padding: 14 }}
      >
        <Ionicons name="chevron-back" size={25} />
      </Pressable>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }}>
        <Text
          style={{
            fontWeight: "800",
            fontSize: 29,
            margin: 12,
            letterSpacing: -0.9,
          }}
        >
          {title}
        </Text>
        {children}
      </ScrollView>
      {foot}
    </SafeAreaView>
  );
}
export function Action({ label, press }: { label: string; press: () => void }) {
  return (
    <Pressable
      onPress={press}
      style={{
        backgroundColor: blue,
        borderRadius: 30,
        padding: 16,
        margin: 16,
      }}
    >
      <Text
        style={{
          color: "white",
          fontWeight: "700",
          textAlign: "center",
          fontSize: 16,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Row({
  title,
  sub,
  icon,
  press,
  status,
  trash,
}: {
  title: string;
  sub?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  press?: () => void;
  status?: string;
  trash?: boolean;
}) {
  return (
    <Pressable
      onPress={press}
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        backgroundColor: "white",
        alignItems: "center",
        borderRadius: 10,
      }}
    >
      {icon && <Ionicons name={icon} color="#777" size={20} />}
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={{ fontSize: 16, fontWeight: "600" }}>{title}</Text>
        {!!sub && (
          <Text style={{ fontSize: 14, color: muted, lineHeight: 20 }}>
            {sub}
          </Text>
        )}
      </View>
      {status === "On" && <Ionicons name="ellipse" size={9} color="#08ba8b" />}
      {!!status && <Text style={{ color: muted }}>{status}</Text>}
      {press && (
        <Ionicons
          color="#888"
          name={trash ? "trash-outline" : "chevron-forward"}
          size={19}
        />
      )}
    </Pressable>
  );
}
type Device = {
  handle: string;
  model: string;
  is_here: boolean;
  recognized: boolean;
  started: string;
  method?: string;
};
export function SecurityCenter({ page }: { page: string }) {
  const router = useRouter(),
    { session } = useAuth(),
    user = session?.user;
  const [rows, set] = useState<Device[]>([]),
    [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [choice, select] = useState(""),
    [history, log] = useState<any[]>([]),
    [totp, enable] = useState(false);
  function go(page: string) {
    router.push({ pathname: "/profile/controls", params: { page } });
  }
  async function load(operation = "list", device_key?: string) {
    wait(true);
    fail("");
    try {
      if (operation === "others") {
        const r = await supabase.auth.signOut({ scope: "others" });
        if (r.error) throw r.error;
        operation = "list";
      }
      const result = await supabase.rpc("brelap_devices", {
        operation,
        device_key: device_key || null,
      });
      if (result.error) throw result.error;
      set(result.data || []);
      if (page === two) {
        const r = await supabase.auth.mfa.listFactors();
        if (r.error) throw r.error;
        enable(!!r.data.totp.length);
      }
      if (page === alerts || page === security) {
        const r = await supabase.rpc("signin_activity");
        if (r.error) throw r.error;
        log(
          (r.data || []).filter(
            (x: any) =>
              !x.current_device &&
              Date.parse(x.signed_in) > Date.now() - 604800000,
          ),
        );
      }
      if (operation === "trust") router.back();
    } catch (e: any) {
      fail(e.message || "Unable to load devices.");
    } finally {
      wait(false);
    }
  }
  const [email, update] = useState(user);
  useFocusEffect(
    React.useCallback(() => {
      fail("");
      if (page === "Email") {
        supabase.auth.getUser().then((r) => {
          if (r.error) fail(r.error.message);
          else update(r.data.user);
          wait(false);
        });
        return;
      }
      if (page === auth) {
        wait(false);
        return;
      }
      void load();
    }, [page, user?.id]),
  );
  const confirm = (op: string, d?: Device) =>
    Alert.alert(
      op === "trust"
        ? "Trust this session?"
        : op === "forget"
          ? "Remove trust?"
          : d
            ? "Sign out " + d.model + "?"
            : "Sign out all other devices?",
      op === "trust"
        ? "Only mark devices you recognize. Two-step verification stays on."
        : op === "forget"
          ? "This device will remain signed in."
          : "This device stays signed in. Removed devices will need to sign in again. Offline copies may remain until they reconnect.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text:
            op === "trust" ? "Trust" : op === "forget" ? "Remove" : "Sign out",
          style: op === "trust" ? "default" : "destructive",
          onPress: () => void load(op, d?.handle),
        },
      ],
    );
  const mask = (user?.email || "").replace(/^(.).*@/, "$1***@"),
    phone = user?.phone
      ? "•••• " + user.phone.slice(-4)
      : "Phone verification is unavailable";
  const device = (d: Device) => (
    <Row
      key={d.handle}
      title={d.model}
      icon="phone-portrait-outline"
      sub={
        (d.method || "Sign-in") + " · " + new Date(d.started).toLocaleString()
      }
      trash={page !== add}
      press={
        page === devices && d.is_here
          ? undefined
          : () =>
              confirm(
                page === add ? "trust" : page === trusted ? "forget" : "revoke",
                d,
              )
      }
    />
  );
  const available = rows.filter((d) => d.recognized === (page === trusted));
  return (
    <Screen
      title={
        page === two
          ? "2-step verification"
          : page === devices
            ? "Manage devices"
            : page === security
              ? "Security"
              : page
      }
      foot={
        !busy &&
        !error &&
        (page === trusted ? (
          <Action label="Trust another device" press={() => go(add)} />
        ) : page === devices && rows.some((d) => !d.is_here) ? (
          <Action
            label="Sign out other devices"
            press={() => confirm("others")}
          />
        ) : page === alerts ? (
          <Action label="Done" press={() => router.back()} />
        ) : null)
      }
    >
      {busy ? (
        <ActivityIndicator />
      ) : error ? (
        <Row
          title={error}
          sub="Tap to retry"
          press={() =>
            page === "Email"
              ? router.replace({
                  pathname: "/profile/controls",
                  params: { page },
                })
              : void load()
          }
        />
      ) : page === "Email" ? (
        <View
          style={{
            backgroundColor: "white",
            padding: 18,
            borderRadius: 12,
            flexDirection: "row",
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 16, flexShrink: 1 }}>
            {email?.email || "No email linked"}
          </Text>
          {email?.email_confirmed_at ? (
            <Ionicons
              accessibilityLabel="Verified"
              name="checkmark-circle"
              color="#09ad72"
              size={22}
            />
          ) : (
            <Text>Unverified</Text>
          )}
        </View>
      ) : page === auth ? (
        <Authenticator />
      ) : page === security ? (
        <>
          <Ionicons
            name="shield-checkmark-outline"
            size={50}
            style={{ alignSelf: "center" }}
          />
          <Row
            title="Security alerts"
            sub={history.length + " other sign-ins in the last 7 days"}
            press={() => go(alerts)}
          />
          <Row
            title="Your devices"
            sub={rows
              .map((d) => d.model + (d.is_here ? " · This device" : ""))
              .join("\n")}
            press={() => go(devices)}
          />
          <Row title="2-step verification" press={() => go(two)} />
        </>
      ) : page === alerts ? (
        <>
          {!history.length && (
            <View
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
                gap: 18,
              }}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={56}
                color="#09b786"
              />
              <Text>No other recorded sign-ins in the last 7 days.</Text>
            </View>
          )}
          {history.map((h) => (
            <Row
              key={h.signed_in}
              title={h.device}
              sub={new Date(h.signed_in).toLocaleString()}
              press={() => go(devices)}
            />
          ))}
          <Row title="Contact us" press={() => router.push("/profile/help")} />
        </>
      ) : page === devices ? (
        <>
          <Text>Current device</Text>
          {rows.filter((d) => d.is_here).map(device)}
          <Text>Other devices you’ve logged in on</Text>
          {rows.filter((d) => !d.is_here).map(device)}
          {rows.length === 1 && <Text>No other active sessions</Text>}
        </>
      ) : page === trusted || page === add ? (
        <>
          <Text style={{ color: muted }}>
            Recognize a signed-in device for this session. This never skips a
            verification challenge.
          </Text>
          {available.map(device)}
          {!available.length && (
            <Text style={{ textAlign: "center", marginTop: 100 }}>
              No available devices
            </Text>
          )}
        </>
      ) : (
        <>
          <Text style={{ color: muted, lineHeight: 21, marginHorizontal: 12 }}>
            Use an authenticator code as a second step when you sign in. Email
            and password are sign-in and recovery methods.
          </Text>
          <Text style={{ color: muted, marginLeft: 12 }}>
            Verification methods
          </Text>
          <View style={{ borderRadius: 12, backgroundColor: "white" }}>
            <Row
              title="Phone"
              icon="phone-portrait"
              sub={phone}
              status="Off"
              press={() => select("Phone")}
            />
            <Row
              title="Email"
              icon="mail"
              sub={mask}
              status={user?.email_confirmed_at ? "Verified" : "Unverified"}
              press={() => select("Email")}
            />
            <Row
              title={auth}
              icon="shield"
              sub="Get a code from Duo Mobile or Google Authenticator."
              status={totp ? "On" : "Off"}
              press={() => select(auth)}
            />
            <Row
              title="Password"
              icon="lock-closed"
              sub="Reset by email"
              press={() => select("Password")}
            />
          </View>
          <Row title="Manage trusted devices" press={() => go(trusted)} />
          <Modal
            transparent
            visible={!!choice}
            animationType="fade"
            onRequestClose={() => select("")}
          >
            <View
              style={{
                flex: 1,
                backgroundColor: "#0007",
                justifyContent: "center",
                padding: 38,
              }}
            >
              <View
                style={{
                  borderRadius: 21,
                  overflow: "hidden",
                  backgroundColor: "white",
                }}
              >
                <Text
                  style={{
                    fontWeight: "700",
                    fontSize: 21,
                    textAlign: "center",
                    padding: 20,
                  }}
                >
                  {choice === "Email"
                    ? mask
                    : choice === "Phone"
                      ? phone
                      : choice}
                </Text>
                <Text
                  style={{
                    textAlign: "center",
                    paddingHorizontal: 20,
                    paddingBottom: 20,
                    color: muted,
                  }}
                >
                  {choice === auth
                    ? totp
                      ? "Verify a code to remove your authenticator before pairing another."
                      : "Pair an app to generate verification codes."
                    : choice === "Email"
                      ? "Your account email is used for recovery."
                      : choice === "Password"
                        ? "Send a reset link to your email."
                        : "SMS codes are currently unavailable."}
                </Text>
                {[
                  ...(choice === "Phone"
                    ? []
                    : [
                        choice === "Email"
                          ? "View email"
                          : choice === auth
                            ? totp
                              ? "Remove"
                              : "Set up"
                            : "Update",
                      ]),
                  "Cancel",
                ].map((label) => (
                  <Pressable
                    key={label}
                    onPress={() => {
                      select("");
                      if (label !== "Cancel")
                        choice === "Password"
                          ? router.push("/forgot-password")
                          : go(choice);
                    }}
                    style={{
                      borderTopWidth: 0.5,
                      borderColor: "#ddd",
                      padding: 16,
                    }}
                  >
                    <Text
                      style={{
                        textAlign: "center",
                        fontSize: 17,
                        fontWeight: label === "Cancel" ? "400" : "600",
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </Modal>
        </>
      )}
    </Screen>
  );
}
