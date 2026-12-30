import { CardBackdrop } from "../components/CardBackdrop";
import { useLocalSearchParams } from "expo-router";
import { CopyId, Help } from "../components/OrderKit";
import { DeliveryHub } from "../components/DeliveryHub";
import { useCachedRows } from "../data/screenCache";
import { BackHandler } from "react-native";
import { Dialog as Alert } from "../components/Dialogs";
import { Places } from "../components/Places";
import { Scene } from "../components/Scene";
import { useCallback, useRef, useState } from "react";
import { Pressable } from "../components/TouchFeedback";
import {
  Keyboard,
  Linking,
  ScrollView,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import * as Location from "expo-location";
import A, {
  FadeInDown,
  ZoomIn,
  LinearTransition,
} from "react-native-reanimated";
import { supabase } from "../supabase";
import { DeviceMap } from "../components/DeviceMap";
import { type Point, inBounds } from "../components/geography";
import { IconButton } from "../components/IconButton";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";

const services = [
  ["Delivery", "bicycle-outline"],
  ["Cargo", "cube-outline"],
  ["Rides", "car-outline"],
] as const;
const accra = { latitude: 5.56, longitude: -0.187 };
type Stop = Point & { label: string };
type RequestRow = {
  repair_id?: string;
  id: string;
  status: string;
  service: string;
  pickup: string;
  destination: string;
  pickup_lat: number;
  pickup_lon: number;
  destination_lat: number;
  destination_lon: number;
};
export default function Delivery() {
  const router = useRouter(),
    { session } = useAuth();
  const { request, repair } = useLocalSearchParams<{
    request?: string;
    repair?: string;
  }>();
  const [preview, previewStop] = useState(request || "");
  const [service, choose] = useState("Delivery");
  const [index, select] = useState(0),
    [point, move] = useState<Point>(accra);
  const [located, locatePin] = useState(false);
  const [stops, setStops] = useState<(Stop | null)[]>([null, null]);
  const [label, setLabel] = useState(""),
    [editing, edit] = useState(true);
  const [rows, setRows] = useCachedRows<RequestRow>("requests-delivery");
  const [hub, home] = useState(!request && !repair);
  const [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  const [confirmed, confirm] = useState("");
  const [historyError, report] = useState(false);
  const lock = useRef(false);
  const uid = session?.user.id;
  useFocusEffect(
    useCallback(() => {
      let live = true;
      async function refresh() {
        if (!uid) return;
        const { data, error } = await supabase
          .from("delivery_requests")
          .select("*")
          .eq("customer_id", uid)
          .order("created_at", { ascending: false })
          .limit(1000);
        if (live) {
          report(!!error);
          if (data) setRows(data);
        }
      }
      void refresh();
      const timer = setInterval(refresh, 30000);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }, [uid, confirmed]),
  );
  function focus(n: number) {
    select(n);
    locatePin(!!stops[n]);
    move(stops[n] || stops[0] || accra);
    setLabel(stops[n]?.label || "");
    edit(true);
    warn("");
  }
  async function locate(gps: boolean) {
    if (lock.current) return;
    Keyboard.dismiss();
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      const parts = label.split(",").map((v) => Number(v.trim()));
      if (
        !gps &&
        parts.length === 2 &&
        parts.every(Number.isFinite) &&
        label.split(",").every((v) => v.trim())
      ) {
        const parsed = { latitude: parts[0], longitude: parts[1] };
        if (!inBounds(parsed)) throw Error("Choose coordinates.");
        move(parsed);
        locatePin(true);
        return;
      }
      if (
        (await Location.requestForegroundPermissionsAsync()).status !==
        "granted"
      )
        throw Error(
          "Location permission is off. Enter latitude, longitude instead.",
        );
      const p = gps
        ? (
            await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            })
          ).coords
        : (await Location.geocodeAsync(label.trim())).find(inBounds);
      if (!p || !inBounds(p))
        throw Error("No matching location. Enter coordinates instead.");
      move(p);
      locatePin(true);
      if (gps) setLabel(p.latitude.toFixed(6) + ", " + p.longitude.toFixed(6));
    } catch (e) {
      warn(e instanceof Error ? e.message : "Enter coordinates instead.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function save() {
    if (!located)
      return warn("Use search or your current location before saving.");
    const name = label.trim();
    if (name.length < 3)
      return warn("Add a street, landmark or postal address for this pin.");
    if (
      stops[1 - index]?.latitude === point.latitude &&
      stops[1 - index]?.longitude === point.longitude
    )
      return warn("Move the pin to a different location.");
    const next = stops.slice();
    next[index] = { ...point, label: name };
    setStops(next);
    warn("");
    Keyboard.dismiss();
    if (next.every(Boolean)) edit(false);
    else {
      locatePin(false);
      select(1 - index);
      setLabel("");
    }
  }
  async function submit() {
    const [a, b] = stops;
    if (!uid || !a || !b || lock.current) return;
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      const { data, error } = await supabase
        .from("delivery_requests")
        .insert({
          ...(repair ? { repair_id: repair } : {}),
          service,
          pickup: a.label,
          destination: b.label,
          pickup_lat: a.latitude,
          pickup_lon: a.longitude,
          destination_lat: b.latitude,
          destination_lon: b.longitude,
        })
        .select()
        .single();
      if (error) throw error;
      setRows((old) => [data, ...old.filter((r) => r.id !== data.id)]);
      confirm(data.id);
    } catch {
      warn(
        "Could not confirm this request. Check recent requests before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function cancel(id: string) {
    const { data, error } = await supabase
      .from("delivery_requests")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("status", "pending")
      .select()
      .single();
    if (error)
      return Alert.alert(
        "Could not cancel",
        "Refresh and check the current status.",
      );
    setRows((old) => old.map((r) => (r.id === id ? data : r)));
  }
  useFocusEffect(
    useCallback(() => {
      if (hub || request || repair) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        home(true);
        return true;
      });
      return () => sub.remove();
    }, [hub]),
  );
  if (hub)
    return (
      <DeliveryHub
        send={() => {
          confirm("");
          previewStop("");
          home(false);
        }}
        requests={rows}
        history={(id) => {
          previewStop(id);
          home(false);
        }}
      />
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
      <View style={[s.row, { paddingHorizontal: 18, paddingVertical: 8 }]}>
        <IconButton
          name="chevron-back"
          onPress={() => (repair || request ? router.back() : home(true))}
        />
        <Text style={[s.bold, { flex: 1, textAlign: "center" }]}>
          Fixora Delivery
        </Text>
<View style={{width:32}}/>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 60 }}
      >
        {preview ? null : confirmed ? (
          <A.View entering={FadeInDown.duration(260)} style={s.panel}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
            <A.View entering={ZoomIn.springify()}>
              <Ionicons
                name="checkmark-circle"
                color={colors.green}
                size={48}
              />
            </A.View>
            <Text style={s.title}>Request saved</Text>
            <Text style={s.sub}>
              Check your request status below. No payment was taken.
            </Text>
            <Pressable
              onPress={() => {
                if (repair) return router.back();
                confirm("");
                setStops([null, null]);
                select(0);
                edit(true);
                setLabel("");
                move(accra);
                locatePin(false);
              }}
            >
              <Text style={s.link}>
                {repair ? "Return to repair" : "New request"}
              </Text>
            </Pressable>
          </A.View>
        ) : (
          <>
            <Text style={s.title}>
              {repair ? "Your pickup and repair shop" : "Where to?"}
            </Text>
            <View style={s.row}>
              {services
                .filter(([name]) => !repair || name === "Delivery")
                .map(([name, icon]) => (
                  <Pressable
                    disabled={busy}
                    key={name}
                    onPress={() => choose(name)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: name === service }}
                    style={[s.service, name === service && s.selected]}
                  >
                    <Ionicons
                      name={icon}
                      size={24}
                      color={service === name ? colors.blue : colors.ink}
                    />
                    <Text style={s.bold}>{name}</Text>
                  </Pressable>
                ))}
            </View>
            <A.View layout={LinearTransition.duration(200)} style={s.panel}><CardBackdrop radius={20} pattern="silk" strength={0.29} />
              {["Pickup", "Destination"].map((title, n) => (
                <Pressable
                  key={title}
                  disabled={busy}
                  onPress={() => focus(n)}
                  style={s.row}
                >
                  <Ionicons
                    name={n ? "location" : "radio-button-on"}
                    size={21}
                    color={n ? colors.ink : colors.blue}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={s.sub}>{title}</Text>
                    <Text numberOfLines={2} style={s.bold}>
                      {stops[n]?.label || "Set on map"}
                    </Text>
                  </View>
                  {editing && index === n && (
                    <Ionicons name="location" color={colors.blue} size={18} />
                  )}
                </Pressable>
              ))}
            </A.View>
            {editing ? (
              <A.View
                key={index}
                entering={FadeInDown.duration(180)}
                style={{ gap: 12 }}
              >
                <Places
                  title="Search worldwide"
                  select={(v, p) => {
                    setLabel(v);
                    move(p);
                    locatePin(true);
                    warn("");
                  }}
                />{" "}
                <View style={[s.row, s.field]}>
                  <TextInput
                    style={{ flex: 1, color: colors.ink }}
                    value={label}
                    editable={!busy}
                    onChangeText={(v) => {
                      if (label.trim() && located) locatePin(false);
                      setLabel(v);
                    }}
                    placeholderTextColor={colors.muted}
                    maxLength={160}
                    placeholder={index ? "Destination" : "Pickup"}
                    returnKeyType="search"
                    onSubmitEditing={() => locate(false)}
                  />
                  <Pressable
                    accessibilityLabel="Find address"
                    disabled={busy || !label.trim()}
                    hitSlop={10}
                    onPress={() => locate(false)}
                  >
                    <Ionicons name="search" size={22} color={colors.blue} />
                  </Pressable>
                </View>
                <DeviceMap
                  point={point}
                  onChange={(p) => {
                    move(p);
                    locatePin(true);
                  }}
                  label={label}
                  located={located}
                />
                <View style={s.row}>
                  <Text style={[s.sub, { flex: 1 }]}>
                    Drag or tap to place pin
                  </Text>
                  <Pressable disabled={busy} onPress={() => locate(true)}>
                    <Text style={s.link}>Use my location</Text>
                  </Pressable>
                </View>
                <Text style={s.sub}>
                  {located
                    ? point.latitude.toFixed(5) +
                      ", " +
                      point.longitude.toFixed(5) +
                      " · Check the location before saving."
                    : "Use the search icon to confirm your address."}
                </Text>
              </A.View>
            ) : (
              <Text style={s.sub}>
                Test request · A rider and fee have not been assigned. No
                payment will be taken.
              </Text>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: "#af341b" }}>
                {error}
              </Text>
            )}
            <Pressable
              disabled={busy || !uid}
              style={({ pressed }) => [
                s.cta,
                { opacity: pressed || busy ? 0.7 : 1 },
              ]}
              onPress={editing ? save : submit}
            >
              <Text style={[s.bold, { color: "white" }]}>
                {busy
                  ? "Please wait…"
                  : editing
                    ? index
                      ? "Set destination"
                      : "Set pickup"
                    : "Confirm request"}
              </Text>
            </Pressable>
          </>
        )}
        <Text style={[s.bold, { fontSize: 20 }]}>Recent requests</Text>
        {historyError ? (
          <Text>Could not refresh requests.</Text>
        ) : (
          !rows.length && (
            <>
              <Scene name="requests" />
              <Text style={s.sub}>No requests yet.</Text>
            </>
          )
        )}
        {rows
          .filter((r) => !preview || preview === r.id)
          .map((r) => (
            <A.View
              layout={LinearTransition.duration(220)}
              key={r.id}
              style={s.panel}
            ><CardBackdrop radius={20} pattern="orbit" strength={0.29} />
              <View style={s.row}>
                <Text style={[s.bold, { flex: 1 }]}>{r.service}</Text>
                <Text style={[s.link, { textTransform: "capitalize" }]}>
                  {r.status.replace("_", " ")}
                </Text>
              </View>
              <Text style={s.sub}>
                {r.pickup} → {r.destination}
              </Text>
              <CopyId value={r.id} />
              {!!r.repair_id && (
                <Pressable
                  onPress={() =>
                    router.push(("/repair-orders?id=" + r.repair_id) as never)
                  }
                >
                  <Text style={s.link}>Open linked repair →</Text>
                </Pressable>
              )}
              <Help id={r.id} kind="delivery" />
              {preview === r.id && <Stops row={r} />}{" "}
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Pressable
                  onPress={() => previewStop(preview === r.id ? "" : r.id)}
                >
                  <Text style={s.link}>
                    {preview === r.id ? "Close map" : "View stops"}
                  </Text>
                </Pressable>
                {r.status === "pending" && (
                  <Pressable
                    onPress={() =>
                      Alert.alert("Cancel this request?", r.destination, [
                        { text: "Keep" },
                        {
                          text: "Cancel request",
                          style: "destructive",
                          onPress: () => cancel(r.id),
                        },
                      ])
                    }
                  >
                    <Text style={s.bold}>Cancel</Text>
                  </Pressable>
                )}
              </View>
            </A.View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    fontFamily: "JakartaBold",
    fontSize: 27,
    letterSpacing: -1,
    color: colors.ink,
  },
  sub: {
    fontFamily: "JakartaSemi",
    color: "#576475",
    fontSize: 14,
    lineHeight: 20,
  },
  bold: { fontFamily: "JakartaBold", fontSize: 15, color: colors.ink },
  panel: {
    padding: 14,
    gap: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
  },
  service: {
    flex: 1,
    alignItems: "center",
    borderRadius: 18,
    paddingVertical: 15,
    gap: 6,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.soft,
  },
  selected: { backgroundColor: colors.soft, borderColor: colors.blue },
  field: {
    backgroundColor: colors.soft,
    paddingHorizontal: 14,
    borderRadius: 16,
    minHeight: 52,
  },
  link: { fontFamily: "JakartaBold", color: colors.ink, fontSize: 14 },
  cta: {
    backgroundColor: colors.blue,
    borderRadius: 18,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 12,
  },
});

function Stops({ row: r }: { row: RequestRow }) {
  const [dest, set] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <DeviceMap
        point={{
          latitude: dest ? r.destination_lat : r.pickup_lat,
          longitude: dest ? r.destination_lon : r.pickup_lon,
        }}
        located
        label={dest ? r.destination : r.pickup}
        onChange={() => {}}
      />
      <Pressable onPress={() => set(!dest)}>
        <Text style={s.link}>{dest ? "Show pickup" : "Show destination"}</Text>
      </Pressable>
    </View>
  );
}
