import { useEffect, useState, useRef } from "react";
import {
  AppState,
  Text,
  TextInput,
  View,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import * as Location from "expo-location";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { Image } from "../components/DeviceImage";
import { IconButton } from "../components/IconButton";
import { Pressable, ScrollView } from "../components/TouchFeedback";
import { colors } from "../constants/theme";

type Parcel = {
  id: string;
  number: string;
  role: "seller" | "buyer" | "rider";
  buyer: string;
  shop: string;
  address: string;
  pickup?: string;
  rider?: string;
  code: string;
  status: string;
  payment: string;
  currency: string;
  total: number;
  items: { name: string; quantity: number; price: number; image?: string }[];
  events: { status: string; place: string; created_at: string }[];
  created_at: string;
};
const names: Record<string, string> = {
  placed: "Order placed",
  assigned: "Rider assigned",
  transit: "On the way",
  arrived: "Rider arrived",
  delivered: "Delivered",
  cancelled: "Order closed",
};
function Button({
  label,
  onPress,
  disabled = false,
  light = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  light?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        padding: 15,
        borderRadius: 18,
        backgroundColor: light ? "#edf4ff" : colors.blue,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text
        style={[
          s.title,
          { color: light ? colors.blue : "white", textAlign: "center" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Package({ x, refresh }: { x: Parcel; refresh: () => void }) {
  const [handle, setHandle] = useState(""),
    [place, setPlace] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [auto, share] = useState(false),
    [confirm, setConfirm] = useState(false);
  const last = useRef("");
  const seller = x.role === "seller",
    rider = x.role === "rider",
    assign = seller && x.status === "placed",
    travel = rider && x.status === "transit";
  async function move(action: string, location = place) {
    setBusy(true);
    fail("");
    try {
      const { error } = await supabase.rpc("fixora_move", {
        parcel_key: x.id,
        action,
        place: location,
        handle,
      });
      if (error) throw error;
      setPlace("");
      setConfirm(false);
      refresh();
      return true;
    } catch (e: any) {
      fail(e.message || "Try again");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function permission() {
    if (!(await Location.requestForegroundPermissionsAsync()).granted)
      throw Error("Allow location access or enter a place manually.");
  }
  async function gps() {
    setBusy(true);
    fail("");
    try {
      await permission();
      const { coords: c } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setPlace(c.latitude.toFixed(5) + ", " + c.longitude.toFixed(5));
    } catch (e: any) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  useFocusEffect(useCallback(()=>()=>share(false),[]));
  useEffect(() => {
    if (!auto || !travel) return;
    let alive = true,
      watch: Location.LocationSubscription | undefined,
      processing = false;
    (async () => {
      await permission();
      if (!alive) return;
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          distanceInterval: 500,
          timeInterval: 60000,
        },
        async ({ coords }) => {
          if (!alive || processing || AppState.currentState !== "active")
            return;
          processing = true;
          try {
            const [a] = await Location.reverseGeocodeAsync(coords);
            const town = [
              ...new Set([a?.district, a?.city, a?.region].filter(Boolean)),
            ].join(", ");
            if (
              alive &&
              AppState.currentState === "active" &&
              town &&
              town !== last.current &&
              (await move("checkpoint", town))
            )
              last.current = town;
          } catch {
            if (alive)
              fail("Town lookup unavailable. Add a checkpoint manually.");
          } finally {
            processing = false;
          }
        },
      );
      if (!alive) sub.remove();
      else watch = sub;
    })().catch((e) => {
      if (alive) {
        share(false);
        fail(e.message);
      }
    });
    return () => {
      alive = false;
      watch?.remove();
    };
  }, [auto, travel, x.id]);
  const events = [
    { status: "placed", created_at: x.created_at, place: "" },
    ...x.events,
  ];
  return (
    <View style={{ gap: 12 }}>
      <View style={[s.card, { backgroundColor: "#123672" }]}>
        <Text selectable style={[s.title, { color: "#c7ddff" }]}>
          {x.number} · {x.shop}
        </Text>
        <Text
          style={{ fontFamily: "JakartaBold", color: "white", fontSize: 23 }}
        >
          {names[x.status]}
        </Text>
        <Text selectable style={[s.text, { color: "white" }]}>
          Tracking · {x.code}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.title}>@{x.buyer} placed this order</Text>
        {x.items.map((item, i) => (
          <View key={i} style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{item.name}</Text>
              <Text style={s.text}>
                {item.quantity} × {x.currency} {Number(item.price).toFixed(2)}
              </Text>
            </View>
            {!!item.image && (
              <Image
                source={{ uri: item.image }}
                resizeMode="contain"
                style={{ width: 68, height: 68 }}
              />
            )}
          </View>
        ))}
        <Text style={s.title}>
          Items · {x.currency} {Number(x.total).toFixed(2)}
        </Text>
        <Text
          style={[
            s.text,
            { color: x.payment === "settled" ? "#147a56" : "#985308" },
          ]}
        >
          {x.payment === "test"
            ? "Test payment confirmed · No money transferred"
            : x.payment === "settled"
              ? "Payment settled"
              : "Payment unverified · Check before dispatch"}
        </Text>
        {!!x.rider && <Text style={s.text}>Rider · @{x.rider}</Text>}
        {!!x.pickup && (
          <Text selectable style={s.text}>
            Pickup · {x.pickup}
          </Text>
        )}
        <Text selectable style={s.text}>
          Deliver to · {x.address}
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.title}>Package progress</Text>
        {events.map((e, i) => (
          <View key={i} style={s.row}>
            <View
              style={{
                width: 12,
                height: 12,
                borderRadius: 6,
                backgroundColor:
                  i === events.length - 1 ? colors.blue : "#bdd5ff",
              }}
            />
            <View style={{ flex: 1 }}>
              <Text selectable style={s.title}>
                {names[e.status]}
                {e.place ? " · " + e.place : ""}
              </Text>
              <Text style={s.text}>
                {new Date(e.created_at).toLocaleString()}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {(assign || travel) && (
        <View style={s.card}>
          <Text style={s.title}>
            {assign ? "Give to a rider" : "Add a checkpoint"}
          </Text>
          {assign && (
            <TextInput
              style={s.input}
              placeholder="Rider’s Fixora username"
              value={handle}
              autoCapitalize="none"
              onChangeText={(v) => {
                setHandle(v);
                setConfirm(false);
              }}
            />
          )}
          <TextInput
            style={s.input}
            value={place}
            multiline
            placeholder={
              assign ? "Exact shop pickup address" : "Current town or landmark"
            }
            onChangeText={(v) => {
              setPlace(v);
              setConfirm(false);
            }}
          />
          <Button
            disabled={busy}
            light
            label="Use current GPS coordinates"
            onPress={() => {
              setConfirm(false);
              void gps();
            }}
          />
          <Text style={s.text}>
            {assign
              ? "Share only the public shop location. The buyer and rider will see it. The rider will receive the delivery address."
              : "The buyer and seller see each checkpoint. Automatic updates share town names only while this screen is open."}
          </Text>
          {confirm && (
            <Text style={s.title}>
              Assign to @{handle} and share the addresses?
            </Text>
          )}
          <Button
            disabled={busy || !place.trim() || (assign && !handle.trim())}
            label={
              assign
                ? confirm
                  ? "Confirm handoff request"
                  : "Give to a rider"
                : "Post checkpoint"
            }
            onPress={() =>
              assign && !confirm
                ? setConfirm(true)
                : void move(assign ? "assign" : "checkpoint")
            }
          />
          {travel && (
            <Button
              light
              label={auto ? "Stop sharing towns" : "Share towns automatically"}
              onPress={() => share(!auto)}
            />
          )}
        </View>
      )}
      {rider && x.status === "assigned" && (
        <Button
          disabled={busy}
          label="Confirm I collected the package"
          onPress={() => move("pickup")}
        />
      )}
      {travel && (
        <Button
          disabled={busy}
          label="I’ve arrived at the destination"
          onPress={() => move("arrive")}
        />
      )}
      {x.role === "buyer" && x.status === "arrived" && (
        <Button
          disabled={busy}
          label="Confirm I received the package"
          onPress={() => move("receive")}
        />
      )}
      {!!error && <Text style={{ color: "#af2929" }}>{error}</Text>}
    </View>
  );
}
export default function ParcelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    router = useRouter(),
    { session } = useAuth();
  const [rows, set] = useState<Parcel[]>(),
    [error, fail] = useState(""),
    [revision, bump] = useState(0);
  useEffect(()=>{set(undefined)},[id,session?.user.id]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function load() {
        if (!id || !session) return;
        const { data, error } = await supabase.rpc("fixora_parcels", {
          order_key: id,
        });
        if (!active) return;
        fail(error ? "Couldn’t refresh this package." : "");
        if (!error) set(data || []);
      }
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 10000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [id, session?.user.id, revision]),
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f6fa" }}>
      <View style={[s.row, { paddingHorizontal: 16 }]}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={s.title}>Order details</Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 56 }}
        >
          {!rows && !error && <ActivityIndicator />}
          {!!error && <Text style={s.text}>{error}</Text>}
          {rows?.length === 0 && (
            <Text style={s.text}>Package unavailable for this account.</Text>
          )}
          {rows?.map((x) => (
            <Package key={x.id} x={x} refresh={() => bump((n) => n + 1)} />
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    paddingVertical: 7,
  },
  title: { fontSize: 15, fontFamily: "JakartaBold", color: colors.ink },
  text: {
    color: "#53617a",
    lineHeight: 21,
    fontSize: 14,
    fontFamily: "Jakarta",
  },
  card: { padding: 18, borderRadius: 21, backgroundColor: "white", gap: 12 },
  input: {
    padding: 14,
    backgroundColor: "#f1f4f9",
    borderRadius: 13,
    fontSize: 15,
    color: colors.ink,
  },
});
