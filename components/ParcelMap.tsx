import { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  AppState,
  Animated,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useReducedMotion } from "react-native-reanimated";
import { useDial } from "./Calls";
import { StreetMap } from "./StreetMap";
import { type Point, tile, inBounds } from "./geography";
import { supabase } from "../supabase";
import { colors } from "../constants/theme";
import { ProductThumb, labels, Progress } from "./DeliveryHub";
import QRCode from "react-native-qrcode-svg";

type Position = Point & { seen: string };
function RiderMap({ point }: { point: Position }) {
  const prior = useRef(point),
    shift = useRef(new Animated.ValueXY()).current;
  const reduce = useReducedMotion();
  const [trail, record] = useState<Point[]>([point]);
  useEffect(() => {
    const a = tile(prior.current, 15),
      b = tile(point, 15);
    const x = (a.x - b.x) * 256,
      y = (a.y - b.y) * 256;
    prior.current = point;
    if (!x && !y) return;
    record((old) => old.concat(point).slice(-15));
    if (!reduce && Math.hypot(x, y) < 160) {
      shift.setValue({ x, y });
      Animated.timing(shift, {
        toValue: { x: 0, y: 0 },
        duration: 1100,
        useNativeDriver: true,
      }).start();
    }
  }, [point.latitude, point.longitude, reduce]);
  return (
    <StreetMap
      point={point}
      onChange={() => {}}
      trail={trail}
      marker={
        <Animated.View
          style={{
            transform: shift.getTranslateTransform(),
            backgroundColor: colors.blue,
            borderWidth: 3,
            borderColor: "white",
            borderRadius: 23,
            padding: 7,
            elevation: 5,
          }}
        >
          <Ionicons name="cube" color="white" size={23} />
        </Animated.View>
      }
    />
  );
}
export function ParcelMap({
  x,
  riderId,
}: {
  x: {
    id: string;
    role: string;
    status: string;
    shop: string;
    code: string;
    pickup?: string;
    address: string;
    rider?: string;
    items: { name: string; image?: string }[];
  };
  riderId?: string;
}) {
  const [point, locate] = useState<Position | null>(null),
    [qr, show] = useState(false);
  const dial = useDial(),
    router = useRouter();
  useFocusEffect(
    useCallback(() => {
      let active = true,
        pending = false;
      if (x.status !== "transit") {
        locate(null);
        return;
      }
      async function read() {
        if (pending || AppState.currentState !== "active") return;
        pending = true;
        try {
          const { data, error } = await supabase.rpc("parcel_position", {
            parcel_key: x.id,
          });
          if (active && !error) locate(data && inBounds(data) ? data : null);
        } finally {
          pending = false;
        }
      }
      void read();
      const id = setInterval(() => void read(), 8000);
      return () => {
        active = false;
        clearInterval(id);
      };
    }, [x.id, x.status]),
  );
  useEffect(() => {
    if (!point) return;
    const timer = setTimeout(
      () => locate(null),
      Math.max(1, Date.parse(point.seen) + 300000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [point]);
  return (
    <View
      style={{
        borderRadius: 26,
        backgroundColor: "#101b30",
        overflow: "hidden",
      }}
    >
      {point && x.status === "transit" ? (
        <>
          <RiderMap point={point} />
          <Text style={{ color: "#d1def4", padding: 12, fontSize: 12 }}>
            Last rider update · {new Date(point.seen).toLocaleTimeString()}
          </Text>
        </>
      ) : (
        <View style={{ padding: 19, gap: 6 }}>
          <Text style={{ color: "#bacdec", fontSize: 12 }}>{x.shop}</Text>
          <Text
            style={{ fontFamily: "JakartaBold", fontSize: 23, color: "white" }}
          >
            {labels[x.status] || x.status}
          </Text>
          {x.status === "transit" && (
            <Text style={{ color: "#cad6e8" }}>
              Waiting for a rider location update
            </Text>
          )}
        </View>
      )}
      <View
        style={{
          padding: 16,
          backgroundColor: "white",
          borderRadius: 23,
          gap: 14,
        }}
      >
        <View style={s.row}>
          <ProductThumb uri={x.items?.[0]?.image} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text selectable style={s.bold}>
              {x.code}
            </Text>
            <Text style={s.small} numberOfLines={1}>
              {x.items?.[0]?.name || x.shop}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Show tracking QR code"
            hitSlop={12}
            onPress={() => show(!qr)}
          >
            <Ionicons name="qr-code-outline" size={25} />
          </Pressable>
        </View>
        {qr && (
          <View style={{ alignItems: "center", padding: 12 }}>
            <QRCode size={170} value={x.code} />
          </View>
        )}
        <View style={{ ...s.row, alignItems: "flex-start" }}>
          {[
            ["From", x.pickup || x.shop],
            ["To", x.address],
          ].map(([label, value]) => (
            <View key={label} style={{ flex: 1, gap: 4 }}>
              <Text style={s.small}>{label}</Text>
              <Text style={s.bold} numberOfLines={3}>
                {value}
              </Text>
            </View>
          ))}
        </View>
        <Progress stage={x.status} />
      </View>
      {!!x.rider && (
        <View style={[s.row, { padding: 16 }]}>
          <Ionicons name="bicycle" size={27} color="#91c2ff" />
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#adbed9", fontSize: 12 }}>
              Delivery rider
            </Text>
            <Text style={{ ...s.bold, color: "white" }}>@{x.rider}</Text>
          </View>
          {!!riderId && x.role !== "rider" && (
            <>
              <Pressable
                accessibilityLabel="Call rider"
                style={s.action}
                onPress={() => dial({ id: riderId, username: x.rider }, false)}
              >
                <Ionicons name="call" color="#14243c" size={18} />
              </Pressable>
              <Pressable
                accessibilityLabel="Message rider"
                style={[s.action, { backgroundColor: colors.blue }]}
                onPress={() =>
                  router.push(("/chat?messageTo=" + riderId) as never)
                }
              >
                <Ionicons name="chatbubble" color="white" size={18} />
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  bold: { fontSize: 14, color: "#15243e", fontFamily: "JakartaBold" },
  small: { fontSize: 12, color: "#677894", fontFamily: "Jakarta" },
  action: {
    height: 44,
    width: 44,
    borderRadius: 22,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
});
