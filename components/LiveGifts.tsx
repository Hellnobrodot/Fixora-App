const art: Record<string, number> = {
  Battery: require("../assets/gifts/Battery.png"),
  Camera: require("../assets/gifts/Camera.png"),
  Crown: require("../assets/gifts/Crown.png"),
  Gear: require("../assets/gifts/Gear.png"),
  "Gem stone": require("../assets/gifts/Gem stone.png"),
  Hammer: require("../assets/gifts/Hammer.png"),
  Headphone: require("../assets/gifts/Headphone.png"),
  Laptop: require("../assets/gifts/Laptop.png"),
  Lion: require("../assets/gifts/Lion.png"),
  "Mobile phone": require("../assets/gifts/Mobile phone.png"),
  "Motor scooter": require("../assets/gifts/Motor scooter.png"),
  Rocket: require("../assets/gifts/Rocket.png"),
  Rose: require("../assets/gifts/Rose.png"),
  Screwdriver: require("../assets/gifts/Screwdriver.png"),
  Toolbox: require("../assets/gifts/Toolbox.png"),
  Wrench: require("../assets/gifts/Wrench.png"),
};
import { useState, useEffect, useRef } from "react";
import {
  Image,
  View,
  Text,
  ScrollView,
  Vibration,
  StyleSheet,
} from "react-native";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import A, {
  FadeInDown,
  ZoomIn,
  LinearTransition,
} from "react-native-reanimated";
import { useAudioPlayer } from "expo-audio";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { FixoraSticker, stickerNames } from "./FixoraStickers";
import type { Activity } from "./LiveMedia";
const s = StyleSheet.create({
  panel: {
    borderRadius: 22,
    padding: 12,
    backgroundColor: "#121218f5",
    gap: 9,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 7 },
  text: { fontSize: 13, fontWeight: "600", color: "white" },
  tile: {
    width: "25%",
    alignItems: "center",
    paddingVertical: 5,
    gap: 2,
    borderRadius: 15,
  },
  send: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#ff385d",
    borderRadius: 24,
  },
});
export function LiveTray({
  pass,
  stickers,
  host,
  send,
  close,
  initial,
}: {
  pass: string;
  stickers: boolean;
  host: boolean;
  send: (name: string) => void;
  close: () => void;
  initial: string;
}) {
  const [mode, tab] = useState(initial),
    [selected, pick] = useState("Rose"),
    [qty, count] = useState(1),
    [data, set] = useState<{
      balance: number;
      prices: Record<string, number>;
    }>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const locked = useRef(false),
    request = useRef({ key: "", id: "" });
  async function load(purchase = false) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    warn("");
    try {
      const key = selected + qty;
      if (purchase && request.current.key !== key)
        request.current = { key, id: randomUUID() };
      const { data, error } = await supabase.rpc("live_gifts", {
        pass_id: pass,
        ...(purchase
          ? {
              gift_name: selected,
              quantity: qty,
              request_id: request.current.id,
            }
          : {}),
      });
      if (error) throw error;
      set(data);
      if (purchase) {
        request.current.key = "";
        Vibration.vibrate(16);
        close();
      }
    } catch (e: any) {
      warn(e.message || "Unable to refresh gifts");
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (mode === "gifts") void load();
  }, [mode]);
  const total = (data?.prices[selected] || 0) * qty;
  const [page, change] = useState(0);
  return (
    <A.View entering={FadeInDown.duration(160)} style={s.panel}>
      <View style={s.row}>
        {(host
          ? ["stickers"]
          : stickers
            ? ["gifts", "stickers"]
            : ["gifts"]
        ).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              tab(t);
              change(0);
            }}
            style={{
              padding: 8,
              borderRadius: 16,
              backgroundColor: t === mode ? "#ffffff25" : "transparent",
            }}
          >
            <Text style={[s.text, { textTransform: "capitalize" }]}>{t}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Close tray" hitSlop={10} onPress={close}>
          <Ionicons name="chevron-down" color="white" size={23} />
        </Pressable>
      </View>
      {mode === "stickers" ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {stickerNames.slice(page * 8, page * 8 + 8).map((name, i) => (
              <Pressable
                key={name + i}
                style={s.tile}
                accessibilityLabel={"Send " + name}
                onPress={() => send(name)}
              >
                <FixoraSticker small index={page * 8 + i} />
              </Pressable>
            ))}
          </View>
          <View style={[s.row, { justifyContent: "center" }]}>
            {Array.from(
              { length: Math.ceil(stickerNames.length / 8) },
              (_, i) => (
                <Pressable
                  key={i}
                  onPress={() => change(i)}
                  style={{
                    borderRadius: 18,
                    padding: 10,
                    backgroundColor: page === i ? "#ffffff30" : "transparent",
                  }}
                >
                  <Text style={s.text}>{i + 1}</Text>
                </Pressable>
              ),
            )}
          </View>
        </>
      ) : (
        <>
          <ScrollView
            style={{ maxHeight: 184 }}
            contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap" }}
          >
            {Object.keys(data?.prices || {})
              .sort((a, b) => data!.prices[a] - data!.prices[b])
              .map((k) => (
                <Pressable
                  key={k}
                  style={[
                    s.tile,
                    {
                      backgroundColor:
                        k === selected ? "#ffffff26" : "transparent",
                    },
                  ]}
                  onPress={() => {
                    pick(k);
                    warn("");
                  }}
                >
                  <Image source={art[k]} style={{ width: 45, height: 45 }} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={s.text}>
                    {k}
                  </Text>
                  <Text style={{ color: "#ffda77", fontSize: 12 }}>
                    ● {data?.prices[k]}
                  </Text>
                </Pressable>
              ))}
          </ScrollView>
          {data && (
            <>
              <View style={s.row}>
                <Text style={[s.text, { flex: 1 }]}>
                  ● {data.balance} credits
                </Text>
                {[1, 2, 4, 10].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => {
                      count(n);
                      warn("");
                    }}
                    style={{
                      padding: 9,
                      backgroundColor: n === qty ? "#ffffff25" : "transparent",
                      borderRadius: 15,
                    }}
                  >
                    <Text style={s.text}>×{n}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={s.row}>
                <Text style={[s.text, { flex: 1 }]}>
                  {selected} ×{qty} · {total} credits
                </Text>
                <Pressable
                  disabled={busy}
                  style={s.send}
                  onPress={() =>
                    data.balance < total
                      ? warn(
                          "Top-up required. Credit purchases are not available yet.",
                        )
                      : void load(true)
                  }
                >
                  <Text style={s.text}>
                    {busy ? "…" : data.balance < total ? "Top up" : "Send"}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
          {!!error && <Text style={s.text}>{error}</Text>}
          {!data && (
            <Pressable onPress={() => void load()}>
              <Text style={s.text}>{busy ? "Loading gifts…" : "Retry"}</Text>
            </Pressable>
          )}
        </>
      )}
    </A.View>
  );
}
function Roar() {
  const player = useAudioPlayer(require("../assets/gifts/roar.wav"));
  useEffect(() => {
    player.volume = 0.25;
    player.play();
  }, [player]);
  return null;
}
export function GiftEvent({ event }: { event: Activity }) {
  const [name, qty] = event.body.split("|"),
    [shine, light] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => light(false), 2500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <A.View
      layout={LinearTransition.duration(210)}
      entering={FadeInDown.duration(220)}
      style={[
        s.row,
        {
          alignSelf: "flex-start",
          backgroundColor: "#201942db",
          paddingHorizontal: 13,
          borderRadius: 26,
        },
      ]}
    >
      <Text numberOfLines={2} style={[s.text, { flexShrink: 1 }]}>
        {event.name} sent {name}
      </Text>
      <A.View
        entering={ZoomIn.springify()}
        style={{
          shadowColor: "#ffce59",
          shadowRadius: 14,
          shadowOpacity: 1,
          shadowOffset: { height: 0, width: 0 },
          backgroundColor: shine ? "#ffca4844" : "transparent",
          borderRadius: 40,
        }}
      >
        <Image
          style={{ width: shine ? 62 : 40, height: shine ? 62 : 40 }}
          source={art[name]}
        />
      </A.View>
      <Text
        style={{
          color: "#ffdb6d",
          fontSize: 21,
          fontWeight: "900",
          fontStyle: "italic",
        }}
      >
        ×{qty}
      </Text>
      {shine && name === "Lion" && <Roar />}
    </A.View>
  );
}
