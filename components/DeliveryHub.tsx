import { CopyId } from "./OrderKit";
import { useCallback, useState, useRef } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AppState,
  NativeModules,
  Modal,
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import A, { FadeInDown } from "react-native-reanimated";
import { Image } from "./DeviceImage";
import { Scene } from "./Scene";
import { useCachedRows } from "../data/screenCache";
import { useAuth } from "../data/AuthContext";
import { getProfile } from "../data/profileStore";
import { supabase } from "../supabase";
import { Dialog } from "./Dialogs";
import { colors } from "../constants/theme";
export type Delivery = {
  id: string;
  order_id: string;
  number: string;
  role: string;
  shop: string;
  pickup: string;
  address: string;
  code: string;
  status: string;
  rider?: string;
  rider_id?: string;
  items?: { name: string; quantity: number; image?: string }[];
};
export const stages = ["placed", "assigned", "transit", "arrived", "delivered"];
export const labels: Record<string, string> = {
  placed: "Order placed",
  assigned: "Awaiting pickup",
  transit: "On the way",
  arrived: "Awaiting confirmation",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  pending: "Order placed",
  processing: "Preparing order",
  shipped: "On the way",
  paid: "Payment received",
};
export function useParcels() {
  const [rows, set, cached, uid] = useCachedRows<Delivery>("delivery-inbox");
  const [failed, fail] = useState(false),
    [loading, load] = useState(!cached);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function sync() {
        if (!uid) {
          load(false);
          return;
        }
        const { data, error } = await supabase.rpc("delivery_inbox");
        if (!active) return;
        if (data) set(data);
        fail(!!error);
        load(false);
      }
      void sync();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void sync();
      }, 20000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [uid, set]),
  );
  return { rows, failed, loading };
}
export function Progress({ stage }: { stage: string }) {
  const at = stages.indexOf(stage);
  if (at < 0) return null;
  return (
    <View style={{ gap: 8, paddingTop: 10 }}>
      <View style={s.row}>
        {stages.map((k, i) => (
          <View
            key={k}
            style={{
              flex: i === 4 ? 0 : 1,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <View
              style={{
                width: 13,
                height: 13,
                borderRadius: 9,
                borderWidth: 3,
                borderColor: i <= at ? colors.blue : "#dce3ee",
                backgroundColor: i < at ? colors.blue : "white",
              }}
            />
            {i !== 4 && (
              <View
                style={{
                  height: 3,
                  flex: 1,
                  backgroundColor: i < at ? colors.blue : "#e5eaf2",
                }}
              />
            )}
          </View>
        ))}
      </View>
      <View style={s.row}>
        {["Placed", "On the way", "Delivered"].map((k) => (
          <Text key={k} style={s.small}>
            {k}
          </Text>
        ))}
      </View>
    </View>
  );
}
export function ProductThumb({
  uri,
  size = 56,
}: {
  uri?: string;
  size?: number;
}) {
  const [broken, set] = useState(false);
  return (
    <View
      style={{
        width: size,
        height: size,
        backgroundColor: "#edf3ff",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 16,
        overflow: "hidden",
      }}
    >
      {uri && !broken ? (
        <Image
          resizeMode="contain"
          source={{ uri }}
          style={{ width: size, height: size }}
          onError={() => set(true)}
        />
      ) : (
        <Ionicons name="cube" size={size * 0.56} color={colors.blue} />
      )}
    </View>
  );
}
export function DeliveryHub({
  send,
  requests,
  history,
}: {
  send: () => void;
  requests: any[];
  history: (id: string) => void;
}) {
  const router = useRouter(),
    { session } = useAuth(),
    profile = getProfile(),
    { rows, failed, loading } = useParcels();
  const [code, type] = useState(""),
    [scan, show] = useState(false),
    [past, tab] = useState(false);
  const [issue, warn] = useState("");
  function open(item: Delivery) {
    router.push(
      ("/parcel?id=" + item.order_id + "&parcel=" + item.id) as never,
    );
  }
  function find(raw: string) {
    const value = raw.trim().toUpperCase();
    if (!value) return router.push("/profile/orders");
    const match = rows.find((x) =>
      [x.code, x.number, x.id, x.order_id].some(
        (k) => String(k).toUpperCase() === value,
      ),
    );
    const request = requests.find((x) =>
      [x.id, x.id.slice(0, 8)].some((k) => k.toUpperCase() === value),
    );
    if (match) open(match);
    else if (request) history(request.id);
    else
      warn(
        "No matching package in this account. Check the code and try again.",
      );
  }
  const list = rows.filter(
    (x) => ["cancelled", "delivered"].includes(x.status) === past,
  );
  const other = requests.filter(
    (x) => ["cancelled", "completed", "delivered"].includes(x.status) === past,
  );
  const name = (
    profile.name ||
    session?.user.user_metadata?.full_name ||
    "there"
  ).split(" ")[0];
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#101b30" }}
      edges={["top"]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: "#f4f6fa" }}
        contentContainerStyle={{ paddingBottom: 110 }}
      >
        <View
          style={{
            backgroundColor: "#101b30",
            borderBottomLeftRadius: 34,
            borderBottomRightRadius: 34,
            padding: 18,
            gap: 16,
          }}
        >
          <View style={s.row}>
            <Pressable onPress={() => router.back()} style={s.dark}>
              <Ionicons name="arrow-back" size={22} color="white" />
            </Pressable>
            <Text style={s.white}>Fixora Delivery</Text>
            <Pressable
              onPress={() => router.push("/notifications")}
              style={s.dark}
            >
              <Ionicons name="notifications-outline" size={20} color="white" />
            </Pressable>
          </View>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 19, color: "#b4c2da" }}>Hello,</Text>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 27,
                  fontFamily: "JakartaBold",
                  color: "white",
                }}
              >
                {name} 👋
              </Text>
            </View>
            {!!profile.avatarUrl && (
              <Image
                source={{ uri: profile.avatarUrl }}
                style={{ width: 56, height: 56, borderRadius: 28 }}
              />
            )}
          </View>
          <View
            style={[
              s.row,
              {
                backgroundColor: "white",
                padding: 9,
                paddingLeft: 16,
                borderRadius: 19,
              },
            ]}
          >
            <Ionicons name="search" size={20} color="#4c607c" />
            <TextInput
              style={{ flex: 1, paddingHorizontal: 10, color: "#101b30" }}
              placeholder="Track your parcel"
              placeholderTextColor="#65748b"
              value={code}
              onChangeText={(v) => {
                type(v);
                warn("");
              }}
              returnKeyType="search"
              onSubmitEditing={() => find(code)}
            />
            <Pressable
              style={s.round}
              accessibilityLabel="Scan parcel code"
              onPress={() =>
                NativeModules.FixoraLiveEffects?.version >= 2
                  ? show(true)
                  : Dialog.alert(
                      "Scan a parcel",
                      "Scanning requires the camera build. Enter the tracking code here instead.",
                    )
              }
            >
              <Ionicons name="scan" size={23} color={colors.blue} />
            </Pressable>
          </View>
          {!!issue && <Text style={{ color: "#ffd0b7" }}>{issue}</Text>}
          <View style={[s.row, { gap: 10 }]}>
            {["Send parcel", "Track order"].map((label, i) => (
              <Pressable
                key={label}
                onPress={() => (i ? find(code) : send())}
                style={[
                  s.row,
                  {
                    backgroundColor: "white",
                    borderRadius: 18,
                    flex: 1,
                    padding: 12,
                    justifyContent: "center",
                    gap: 7,
                  },
                ]}
              >
                <View style={[s.round, { backgroundColor: colors.blue }]}>
                  <Ionicons
                    name={i ? "location" : "paper-plane"}
                    color="white"
                    size={17}
                  />
                </View>
                <Text style={s.bold}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ padding: 18, gap: 14 }}>
          <View style={s.row}>
            <Text style={{ ...s.bold, fontSize: 18 }}>
              {past ? "Delivery history" : "Active deliveries"}
            </Text>
            <Pressable hitSlop={12} onPress={() => tab(!past)}>
              <Text style={{ ...s.bold, color: colors.blue }}>
                {past ? "Active" : "History"}
              </Text>
            </Pressable>
          </View>
          {failed && (
            <Text style={s.small}>
              Couldn’t refresh parcels. Showing saved information.
            </Text>
          )}
          {list.map((x, i) => (
            <A.View
              key={x.id}
              entering={FadeInDown.duration(220).delay(Math.min(i, 4) * 45)}
            >
              <Pressable style={s.card} onPress={() => open(x)}>
                <View style={[s.row, { gap: 12 }]}>
                  <View style={{ flex: 1, gap: 5 }}>
                    <CopyId value={x.code} />
                    <Text style={s.small} numberOfLines={1}>
                      {x.shop} · {x.items?.[0]?.name}
                    </Text>
                    <Text style={{ ...s.bold, color: colors.blue }}>
                      {labels[x.status]}
                    </Text>
                  </View>
                  <ProductThumb uri={x.items?.[0]?.image} />
                </View>
                <Progress stage={x.status} />
              </Pressable>
            </A.View>
          ))}
          {other.map((x) => (
            <Pressable style={s.card} key={x.id} onPress={() => history(x.id)}>
              <View style={s.row}>
                <Text style={s.bold}>{x.service}</Text>
                <Text style={{ ...s.small, textTransform: "capitalize" }}>
                  {x.status.replace(/_/g, " ")}
                </Text>
              </View>
              <CopyId value={x.id} />
              <Text style={s.small}>
                {x.pickup} → {x.destination}
              </Text>
            </Pressable>
          ))}
          {!loading && !list.length && !other.length && (
            <View style={{ alignItems: "center", gap: 8 }}>
              <Scene name="requests" width={185} />
              <Text style={s.bold}>
                {past ? "No past deliveries" : "No active deliveries"}
              </Text>
              <Text style={s.small}>Your parcel updates will appear here.</Text>
            </View>
          )}
        </View>
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={{ backgroundColor: "white" }}>
        <View style={[s.row, { paddingHorizontal: 34, paddingVertical: 10 }]}>
          {["Delivery", "Send", "Orders"].map((v, i) => (
            <Pressable
              key={v}
              style={{ alignItems: "center", gap: 3 }}
              onPress={() =>
                i === 0
                  ? tab(false)
                  : i === 1
                    ? send()
                    : router.push("/profile/orders")
              }
            >
              <Ionicons
                name={
                  i === 0 ? "home" : i === 1 ? "add-circle" : "receipt-outline"
                }
                size={i === 1 ? 38 : 22}
                color={i === 2 ? "#65748b" : colors.blue}
              />
              <Text style={s.small}>{v}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
      {scan && (
        <Scan
          close={() => show(false)}
          accept={(v) => {
            show(false);
            type(v);
            find(v);
          }}
        />
      )}
    </SafeAreaView>
  );
}
function Scan({
  close,
  accept,
}: {
  close: () => void;
  accept: (v: string) => void;
}) {
  const { CameraView, useCameraPermissions } =
    require("expo-camera") as typeof import("expo-camera");
  const [permission, request] = useCameraPermissions(),
    scanned = useRef(false),
    [torch, toggle] = useState(false);
  return (
    <Modal onRequestClose={close} animationType="slide">
      <SafeAreaView style={{ flex: 1, padding: 22, gap: 25 }}>
        <View style={s.row}>
          <Pressable hitSlop={16} onPress={close}>
            <Ionicons size={25} name="arrow-back" />
          </Pressable>
          <Text style={{ ...s.bold, fontSize: 18 }}>Scan parcel</Text>
          <Pressable onPress={() => toggle(!torch)}>
            <Ionicons name={torch ? "flash" : "flash-off-outline"} size={23} />
          </Pressable>
        </View>
        <View
          style={{
            height: "62%",
            borderRadius: 32,
            overflow: "hidden",
            backgroundColor: "#101b30",
            justifyContent: "center",
          }}
        >
          {permission?.granted ? (
            <CameraView
              style={{ flex: 1 }}
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ["qr", "code128"] }}
              onBarcodeScanned={({ data }) => {
                if (data && !scanned.current) {
                  scanned.current = true;
                  accept(data);
                }
              }}
            />
          ) : (
            <Pressable onPress={() => void request()}>
              <Text style={[s.white, { textAlign: "center" }]}>
                Allow camera access
              </Text>
            </Pressable>
          )}
        </View>
        <Text style={{ ...s.small, textAlign: "center" }}>
          Place the QR code on your parcel inside the frame.
        </Text>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dark: {
    height: 42,
    width: 42,
    borderRadius: 23,
    backgroundColor: "#24324a",
    alignItems: "center",
    justifyContent: "center",
  },
  round: {
    height: 36,
    width: 36,
    borderRadius: 18,
    backgroundColor: "#eef4ff",
    alignItems: "center",
    justifyContent: "center",
  },
  white: { color: "white", fontSize: 16, fontFamily: "JakartaBold" },
  bold: {
    fontFamily: "JakartaBold",
    color: "#13213a",
    fontSize: 14,
    flexShrink: 1,
  },
  small: { fontSize: 12, color: "#65748b", fontFamily: "Jakarta" },
  card: {
    padding: 15,
    borderRadius: 21,
    gap: 10,
    backgroundColor: "white",
    boxShadow: "0 4px 15px #1831540a",
  },
});
