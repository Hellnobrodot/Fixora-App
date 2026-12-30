import { CarouselIndicator } from "./CarouselIndicator";
const art: Record<string, number> = {
  Battery: require("../assets/gifts/Battery.png"),
  Camera: require("../assets/gifts/Camera.png"),
  Crown: require("../assets/gifts/Crown.png"),
  Gear: require("../assets/gifts/Gear.png"),
  "Gem stone": require("../assets/gifts/Gem stone.png"),
  Hammer: require("../assets/gifts/Hammer.png"),
  Headphone: require("../assets/gifts/Headphone.png"),
  iPhone: require("../assets/models/iphone13promax.png"),
  "MacBook Pro": require("../assets/devices/macbook.jpg"),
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
  type ViewStyle,
  useWindowDimensions,
  View,
  Text,
  ScrollView,
  Vibration,
  StyleSheet,
} from "react-native";
import { LionShow } from "./LionShow";
import { reactions } from "./ReactionPack";
import { characterNames } from "./CharacterPack";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import A, {
  FadeInDown,
  useSharedValue,
  useReducedMotion,
  useAnimatedStyle,
  withTiming,
  Easing,
  interpolate,
  type SharedValue,
  LinearTransition,
} from "react-native-reanimated";
import { useAudioPlayer } from "expo-audio";
import { supabase } from "../supabase";
import { Pressable } from "./TouchFeedback";
import { FixoraSticker, stickerNames } from "./FixoraStickers";
import type { Activity } from "./LiveMedia";
// Display imported packs first without changing persisted chat indices.
const firstImport =
  stickerNames.length - reactions.length - characterNames.length;
const stickerOrder = stickerNames.map(
  (_, i) => (i + firstImport) % stickerNames.length,
);
function Coins({ value }: { value: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <View style={s.coin}>
        <Ionicons name="star" size={11} color="#914600" />
      </View>
      <Text style={s.price} accessibilityLabel={value + " credits"}>
        {value.toLocaleString("en-US")}
      </Text>
    </View>
  );
}
function GiftArt({ name, size }: { name: string; size: number }) {
  const product = name === "iPhone" || name === "MacBook Pro";
  return (
    <Image
      source={art[name]}
      resizeMode={product ? "cover" : "contain"}
      style={{
        width: name === "iPhone" ? size * 0.75 : size,
        height: size,
        borderRadius: product ? size * 0.12 : 0,
      }}
    />
  );
}
const s = StyleSheet.create({
  coin: {
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffc537",
    borderColor: "#ffed96",
    borderWidth: 1.5,
    borderBottomColor: "#d58612",
    borderBottomWidth: 3,
  },
  price: {
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    color: "#ffde80",
  },
  panel: {
    borderWidth: 1,
    borderColor: "#ffffff24",
    borderRadius: 22,
    padding: 9,
    backgroundColor: "#121218f5",
    gap: 6,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 7 },
  text: { fontSize: 13, fontWeight: "600", color: "white" },
  tile: {
    width: "25%",
    alignItems: "center",
    paddingVertical: 3,
    gap: 2,
    borderRadius: 15,
  },
  send: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: "#d52859",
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
  const [w, resize] = useState(0);
  const [page, change] = useState(0);
  const [topup, showTopup] = useState(false);
  if (topup)
    return (
      <View style={s.panel}>
        <Pressable
          style={{ padding: 8 }}
          onPress={() => {
            showTopup(false);
            void load();
          }}
        >
          <Text style={s.text}>‹ Back to gifts</Text>
        </Pressable>
        <ScrollView style={{ maxHeight: 310 }}>
          <Text style={s.text}>Coin purchases are unavailable until store billing is enabled.</Text>
        </ScrollView>
      </View>
    );
  const total = (data?.prices[selected] || 0) * qty;
  const pages = Math.ceil(stickerNames.length / 8);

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
        {mode === "gifts" && data && (
          <Pressable onPress={() => showTopup(true)}>
            <Coins value={data.balance} />
          </Pressable>
        )}
        <Pressable accessibilityLabel="Close tray" hitSlop={10} onPress={close}>
          <Ionicons name="chevron-down" color="white" size={23} />
        </Pressable>
      </View>
      {mode === "stickers" ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ maxHeight: 46 }}
          >
            {Array.from("😀😂😍🥳🔥❤️👏🤩😮😢😡🙌🙏👍💙💯🎉🤝🫶😆🤔😎💪")
              .filter((x) => x !== "️")
              .map((x) => (
                <Pressable
                  key={x}
                  onPress={() => send("emoji:" + x)}
                  style={{ paddingHorizontal: 8 }}
                >
                  <Text style={{ fontSize: 25 }}>{x}</Text>
                </Pressable>
              ))}
          </ScrollView>
          <View onLayout={(e) => resize(e.nativeEvent.layout.width)}>
            {w > 0 && (
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={(e) =>
                  change(Math.round(e.nativeEvent.contentOffset.x / w))
                }
              >
                {Array.from({ length: pages }, (_, page) => (
                  <View
                    key={page}
                    style={{ width: w, flexDirection: "row", flexWrap: "wrap" }}
                  >
                    {stickerOrder.slice(page * 8, page * 8 + 8).map((i) => (
                      <Pressable
                        key={i}
                        style={s.tile}
                        accessibilityLabel={"Send " + stickerNames[i]}
                        onPress={() => send(stickerNames[i])}
                      >
                        <FixoraSticker small index={i} />
                      </Pressable>
                    ))}
                  </View>
                ))}
              </ScrollView>
            )}
            <CarouselIndicator
              count={pages}
              index={page}
              style={{ alignSelf: "center" }}
            />
          </View>{" "}
        </>
      ) : (
        <>
          <ScrollView
            style={{ maxHeight: 188 }}
            contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap" }}
          >
            {Object.keys(data?.prices || {})
              .sort((a, b) => data!.prices[a] - data!.prices[b])
              .map((k) => (
                <Pressable
                  key={k}
                  accessibilityState={{ selected: k === selected }}
                  style={[
                    s.tile,
                    {
                      borderWidth: 1.5,
                      borderColor: k === selected ? "#ffd576" : "transparent",
                      backgroundColor:
                        k === selected ? "#493729" : "transparent",
                    },
                  ]}
                  onPress={() => {
                    pick(k);
                    warn("");
                  }}
                >
                  <GiftArt name={k} size={44} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={s.text}>
                    {k}
                  </Text>
                  <Coins value={data!.prices[k]} />
                </Pressable>
              ))}
          </ScrollView>
          {data && (
            <>
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.text} numberOfLines={1}>
                    {selected} ×{qty}
                  </Text>
                  <Coins value={total} />
                </View>
                {[1, 2, 4, 10].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => {
                      count(n);
                      warn("");
                    }}
                    style={{
                      paddingVertical: 9,
                      paddingHorizontal: 5,
                      backgroundColor: n === qty ? "#ffffff25" : "transparent",
                      borderRadius: 15,
                    }}
                  >
                    <Text style={s.text}>×{n}</Text>
                  </Pressable>
                ))}
                <Pressable
                  disabled={busy || total <= 0}
                  style={s.send}
                  onPress={() =>
                    data.balance < total ? showTopup(true) : void load(true)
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
function SparkleSound() {
  const player = useAudioPlayer(require("../assets/gifts/sparkle.wav"));
  useEffect(() => {
    player.volume = 0.55;
    player.play();
  }, [player]);
  return null;
}

function Spark({ index, time }: { index: number; time: SharedValue<number> }) {
  const style = useAnimatedStyle((): ViewStyle => {
    const phase = (time.value / (2.4 + (index % 4) * 0.45) + index * 0.618) % 1;
    const angle = index * 2.4 + time.value * 0.24;
    const radius = phase * 174;
    const glow = Math.sin(phase * Math.PI);
    return {
      opacity: glow,
      transform: [
        { translateX: Math.cos(angle) * radius },
        { translateY: Math.sin(angle) * radius * 0.85 },
        { rotate: phase * 180 + "deg" },
        { scale: glow * 1.3 },
      ],
    };
  });
  return (
    <A.View style={[{ position: "absolute" }, style]}>
      <Ionicons
        name="sparkles"
        size={12 + (index % 3) * 6}
        color={["#ffe394", "#fff8ed", "#ffac55"][index % 3]}
      />
    </A.View>
  );
}

export function GiftCelebration({ event }: { event: Activity }) {
  return <Show key={event.id} event={event} />;
}
function Show({ event }: { event: Activity }) {
  const [name, qty] = event.body.split("|");
  const { height, width } = useWindowDimensions();
  const size = Math.min(height * 0.25, width * 0.56);
  const time = useSharedValue(0);
  const reduce = useReducedMotion();
  const [done, finish] = useState(false);
  useEffect(() => {
    if (reduce) time.value = 2;
    else
      time.value = withTiming(30, { duration: 30000, easing: Easing.linear });
    const timer = setTimeout(() => finish(true), 30000);
    return () => clearTimeout(timer);
  }, [time, reduce]);
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(
      time.value,
      [0, 0.42, 28.5, 30],
      [0, 1, 1, 0],
      "clamp",
    ),
  }));
  const float = useAnimatedStyle((): ViewStyle => {
    const t = time.value;
    return {
      transform: [
        { translateY: Math.sin(t * 2) * 9 },
        { rotate: Math.sin(t * 1.6) * 5 + "deg" },
        {
          scale:
            interpolate(
              t,
              [0, 0.6, 1, 28.5, 30],
              [0.1, 1.14, 1, 1, 0.75],
              "clamp",
            ) +
            0.055 * Math.sin(t * 3),
        },
      ],
    };
  });
  if (done || !art[name]) return null;
  return (
    <A.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "50%",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          zIndex: 30,
        },
        fade,
      ]}
    >
      {name === "Lion" ? (
        <LionShow />
      ) : (
        <>
          <SparkleSound />
          {[1.65, 1.43, 1.2].map((scale) => (
            <View
              key={scale}
              style={{
                position: "absolute",
                width: size * scale,
                height: size * scale,
                borderRadius: size,
                backgroundColor: "#ffb43122",
                borderWidth: 1,
                borderColor: "#ffdc8944",
              }}
            />
          ))}
          {Array.from({ length: 24 }, (_, index) => (
            <Spark key={index} index={index} time={time} />
          ))}
          <A.View style={float}>
            <GiftArt name={name} size={size} />
          </A.View>
        </>
      )}
      <View
        style={[
          s.row,
          {
            position: "absolute",
            bottom: "12%",
            maxWidth: "92%",
            backgroundColor: "#211626ed",
            borderColor: "#ffda83",
            borderWidth: 1,
            borderRadius: 24,
            paddingHorizontal: 16,
            paddingVertical: 8,
          },
        ]}
      >
        <Text style={[s.text, { flexShrink: 1 }]} numberOfLines={1}>
          {event.name}
        </Text>
        <Text style={s.price}>
          {name} ×{qty}
        </Text>
      </View>
    </A.View>
  );
}

export function GiftEvent({ event }: { event: Activity }) {
  const [name, qty] = event.body.split("|");
  return (
    <A.View
      layout={LinearTransition.duration(210)}
      style={[
        s.row,
        {
          alignSelf: "flex-start",
          backgroundColor: "#201942db",
          paddingHorizontal: 13,
          paddingVertical: 3,
          borderRadius: 26,
        },
      ]}
    >
      <Text numberOfLines={2} style={[s.text, { flexShrink: 1 }]}>
        {event.name} sent {name}
      </Text>
      <GiftArt name={name} size={34} />
      <Text style={s.price}>×{qty}</Text>
    </A.View>
  );
}
