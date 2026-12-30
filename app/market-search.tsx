import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  FlatList,
  Modal,
  StyleSheet,
  Keyboard,
  PanResponder,
  Image,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { BlurView } from "expo-blur";
import Animated, {
  SlideInRight,
  SlideInDown,
  FadeInDown,
  FadeOutUp,
} from "react-native-reanimated";
import * as Location from "expo-location";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Pressable } from "../components/TouchFeedback";
import { listProducts, listMyCart } from "../data/fixoraRepository";
import { supabase } from "../supabase";
import { read, save } from "../data/device";
import { WatchButton } from "../components/Watching";
import { LiveRooms } from "../components/LiveRooms";
import { Art } from "../components/ServiceArt";
import { rankAreas } from "../data/repairDistance";
import { results, listing, sortOptions, Filters } from "../data/marketSearch";
const blue = "#1760ed";
function Icon({
  name,
  on,
  color = "#16191e",
}: {
  name: any;
  on: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={name}
      onPress={on}
      hitSlop={6}
      style={s.icon}
    >
      <Ionicons name={name} size={23} color={color} />
    </Pressable>
  );
}
function Chip({
  name,
  on,
  active = false,
}: {
  name: string;
  on: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={on}
      style={[
        s.chip,
        active && { borderColor: blue, backgroundColor: "#eaf2ff" },
      ]}
    >
      <Text style={[s.text, active && { color: blue }]}>{name}</Text>
    </Pressable>
  );
}
const money = (x: number) =>
  "GH₵" + x.toLocaleString("en-GH", { maximumFractionDigits: 2 });
export default function Market() {
  const router = useRouter(),
    field = useRef<TextInput>(null);
  const [q, type] = useState(""),
    [editing, edit] = useState(true),
    [savedTab, tab] = useState(false),
    [recent, history] = useState<string[]>(() => read("market-history") || []),
    [saved, store] = useState<string[]>(() => read("market-saved") || []);
  const [rows, set] = useState<any[]>([]),
    [busy, load] = useState(true),
    [error, warn] = useState(""),
    [cart, count] = useState(0),
    [ad, banner] = useState(true),
    [live, showLive] = useState(false),
    [cam, scan] = useState(false),
    [permission, ask] = useCameraPermissions();
  const [filters, apply] = useState<Filters>({}),
    [draft, change] = useState<Filters>({}),
    [panel, pick] = useState(""),
    [side, drawer] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function refresh() {
        try {
          const [products, offers, blocks] = await Promise.all([
            listProducts(),
            supabase
              .from("service_offers")
              .select("*")
              .order("created_at", { ascending: false }),
            supabase.rpc("fixora_boundaries"),
          ]);
          if (offers.error || blocks.error) throw Error();
          const hidden = new Set(blocks.data.map((x: any) => x.blocked_id));
          const items = [...products, ...offers.data].filter(
            (x) => !hidden.has(x.owner_id || x.seller_id),
          );
          const ids = [...new Set(items.map((x) => x.owner_id || x.seller_id))];
          const owners = await supabase
            .from("profiles")
            .select("id,full_name,location,is_verified")
            .in("id", ids);
          const byId = new Map(owners.data?.map((x) => [x.id, x]));
          if (active) {
            set(
              items.map((x) => listing(x, byId.get(x.owner_id || x.seller_id))),
            );
            warn("");
          }
        } catch {
          if (active)
            warn("Couldn’t load listings. Reopen search to try again.");
        } finally {
          if (active) load(false);
        }
      }
      refresh();
      listMyCart()
        .then((x) => {
          if (active) count(x.length);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );
  useEffect(() => {
    if (!editing && ad) {
      const t = setTimeout(() => banner(false), 6500);
      return () => clearTimeout(t);
    }
  }, [editing, ad]);
  function run(text: string) {
    Keyboard.dismiss();
    type(text);
    edit(false);
    banner(true);
    apply({});
    if (text.trim()) {
      const list = [
        text.trim(),
        ...recent.filter((r) => r !== text.trim()),
      ].slice(0, 24);
      history(list);
      save("market-history", list);
    }
  }
  function star(text: string) {
    const list = saved.includes(text)
      ? saved.filter((t) => t !== text)
      : [text, ...saved];
    store(list);
    save("market-saved", list);
  }
  function open(name: string) {
    Keyboard.dismiss();
    change(filters);
    drawer(name === "Filter");
    pick(name);
  }
  const values = (k: string) =>
    k === "Sort"
      ? sortOptions
      : [...new Set<string>(rows.map((x) => x.fields[k]).filter(Boolean))];
  const keys = [
    "Sort",
    "Price",
    "Type",
    "Buying format",
    "Condition",
    "Category",
    "Network",
    "Storage",
    "Model",
    "Brand",
    "Location",
    "Delivery",
  ].filter((k) => k === "Price" || values(k).length);
  const data = results(rows, q, filters),
    preview = results(rows, q, draft);
  const [min = "", max = ""] = draft.Price || [];
  const prices = results(rows, q, { ...draft, Price: [] })
    .map((x) => x.price)
    .filter((x) => x != null);
  const ceiling = Math.max(1, ...prices),
    bins = Array<number>(24).fill(0);
  prices.forEach((x) => bins[Math.min(23, Math.floor((24 * x) / ceiling))]++);
  const range = (a: string, b: string) => change({ ...draft, Price: [a, b] });
  const [width, measure] = useState(1);
  function at(x: number) {
    const n = Math.round(Math.min(1, Math.max(0, x / width)) * ceiling);
    if (Math.abs(n - Number(min)) < Math.abs(n - Number(max || ceiling)))
      range(String(n), max);
    else range(min, String(n));
  }
  const slide = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => at(e.nativeEvent.locationX),
    onPanResponderMove: (e) => at(e.nativeEvent.locationX),
  });
  const swipe = (close: () => void, horizontal: boolean) =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(horizontal ? g.dx : g.dy) > 6,
      onPanResponderRelease: (_, g) => {
        if (horizontal ? Math.abs(g.dx) > 36 : g.dy > 30) close();
      },
    }).panHandlers;
  async function choose(v: string) {
    if (v === sortOptions[5]) {
      try {
        if (!(await Location.requestForegroundPermissionsAsync()).granted)
          throw Error();
        const p = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        set((old) =>
          rankAreas(
            old.map((x) => ({ ...x, service_area: x.location })),
            p.coords,
          ),
        );
      } catch {
        warn("Allow location access to sort by distance.");
        pick("");
        return;
      }
    }
    const list = draft[panel] || [];
    change({
      ...draft,
      [panel]:
        panel === "Sort"
          ? [v]
          : list.includes(v)
            ? list.filter((t) => t !== v)
            : [...list, v],
    });
  }
  const cancel = () => pick("");
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
      <View style={[s.row, { padding: 10 }]}>
        <Icon name="arrow-back" on={() => router.back()} />
        <View
          style={[
            s.row,
            {
              flex: 1,
              backgroundColor: "#f3f4f6",
              borderRadius: 30,
              paddingHorizontal: 14,
            },
          ]}
        >
          <Ionicons name="search" size={20} />
          <TextInput
            ref={field}
            style={[s.text, { flex: 1, minHeight: 49 }]}
            placeholder="Search Fixora"
            autoFocus
            value={q}
            onFocus={() => edit(true)}
            onChangeText={type}
            returnKeyType="search"
            onSubmitEditing={() => run(q)}
          />
          {!!q && editing && <Icon name="close" on={() => type("")} />}
        </View>
        {!editing && !!q.trim() && (
          <Icon
            name={saved.includes(q) ? "heart" : "heart-outline"}
            color={saved.includes(q) ? blue : undefined}
            on={() => star(q)}
          />
        )}
        <Icon
          name="camera-outline"
          on={async () => {
            if (permission?.granted || (await ask()).granted) scan(true);
            else warn("Camera permission is needed to scan a code.");
          }}
        />
        <View>
          <Icon name="cart-outline" on={() => router.push("/cart")} />
          {cart > 0 && (
            <Text pointerEvents="none" style={s.badge}>
              {cart}
            </Text>
          )}
        </View>
      </View>
      {!!error && <Text style={s.meta}>{error}</Text>}
      {editing ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.pad}
        >
          <View style={s.row}>
            {["Recent", "Saved"].map((v, i) => (
              <Pressable
                key={v}
                onPress={() => tab(!!i)}
                style={[s.tab, savedTab === !!i && { borderBottomColor: blue }]}
              >
                <Text style={[s.text, savedTab === !!i && { color: blue }]}>
                  {v}
                </Text>
              </Pressable>
            ))}
          </View>
          {(savedTab ? saved : recent)
            .filter((t) => t.toLowerCase().includes(q.toLowerCase()))
            .map((t) => (
              <View key={t} style={s.row}>
                <Pressable
                  style={{ flex: 1, paddingVertical: 15 }}
                  onPress={() => run(t)}
                >
                  <Text style={s.text}>{t}</Text>
                </Pressable>
                <Icon
                  name="close"
                  on={() => {
                    if (savedTab) star(t);
                    else {
                      const a = recent.filter((x) => x !== t);
                      history(a);
                      save("market-history", a);
                    }
                  }}
                />
              </View>
            ))}
          {savedTab && !saved.length && (
            <Text style={s.meta}>
              Tap the heart beside a search to save it.
            </Text>
          )}
          <Text style={s.heading}>{q ? "Suggestions" : "Explore Fixora"}</Text>
          <View style={s.row}>
            {["Products", "Services"].map((v) => (
              <Chip
                key={v}
                name={v}
                on={() => {
                  run(q);
                  apply({ Type: [v] });
                }}
              />
            ))}
          </View>
          {data.slice(0, 8).map((x) => (
            <Pressable key={x.id} style={s.line} onPress={() => run(x.title)}>
              <Ionicons name="search" size={18} />
              <Text numberOfLines={2} style={[s.text, { flex: 1 }]}>
                {x.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <>
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.pad}
            >
              {["Filter", ...keys].map((k) => (
                <Chip
                  key={k}
                  name={
                    (k === "Filter" ? "☷ " : "") +
                    k +
                    (k === "Filter" ? "" : " ⌄")
                  }
                  active={!!filters[k]?.length}
                  on={() => open(k)}
                />
              ))}
            </ScrollView>
          </View>
          <FlatList
            data={data}
            keyExtractor={(x) => x.id}
            contentContainerStyle={s.pad}
            ListHeaderComponent={
              <>
                <Text style={s.heading}>Popular filters</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
                >
                  {["Type", "Storage", "Brand", "Category"].flatMap((k) =>
                    values(k)
                      .slice(0, 4)
                      .map((v) => (
                        <Chip
                          key={k + v}
                          name={v}
                          active={filters[k]?.includes(v)}
                          on={() =>
                            apply({
                              ...filters,
                              [k]: filters[k]?.includes(v) ? [] : [v],
                            })
                          }
                        />
                      )),
                  )}
                </ScrollView>
                {ad && (
                  <Animated.View
                    exiting={FadeOutUp}
                    {...swipe(() => banner(false), true)}
                    style={[
                      s.row,
                      {
                        backgroundColor: "#202936",
                        padding: 14,
                        borderRadius: 12,
                      },
                    ]}
                  >
                    <Text style={[s.text, { flex: 1, color: "white" }]}>
                      ● Fixora Live
                    </Text>
                    <Pressable onPress={() => showLive(true)}>
                      <Text style={[s.text, { color: "white" }]}>
                        See events ›
                      </Text>
                    </Pressable>
                  </Animated.View>
                )}
              </>
            }
            ListEmptyComponent={
              busy ? (
                <ActivityIndicator />
              ) : (
                <Text style={s.meta}>
                  No matches. Try a different search or reset filters.
                </Text>
              )
            }
            renderItem={({ item: x, index }) => (
              <Animated.View
                entering={
                  index < 6
                    ? FadeInDown.duration(210).delay(index * 28)
                    : undefined
                }
              >
                <Pressable
                  style={[
                    s.row,
                    { alignItems: "flex-start", paddingVertical: 10, gap: 15 },
                  ]}
                  onPress={() =>
                    router.push(
                      ((x.service ? "/services-manage?id=" : "/product/") +
                        x.id) as never,
                    )
                  }
                >
                  <View style={s.photo}>
                    {x.service ? (
                      <Art title={x.title} image={x.image} cover />
                    ) : x.image_urls?.[0] ? (
                      <Image
                        style={StyleSheet.absoluteFill}
                        source={{ uri: x.image_urls[0] }}
                        resizeMode="contain"
                      />
                    ) : (
                      <Ionicons name="cube" size={36} />
                    )}
                    <View style={{ position: "absolute", right: 5, top: 5 }}>
                      <WatchButton
                        mode="heart"
                        owner={x.owner_id || x.seller_id}
                        service={x.service ? x.id : undefined}
                        product={x.service ? undefined : x.id}
                      />
                    </View>
                  </View>
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text numberOfLines={3} style={s.text}>
                      {x.title}
                    </Text>
                    <Text numberOfLines={2} style={s.meta}>
                      {x.details || x.fields.Category}
                    </Text>
                    <Text style={s.price}>
                      {x.price == null
                        ? "Request quote"
                        : money(x.price) +
                          (x.high ? " – " + money(x.high) : "")}
                    </Text>
                    <Text style={s.meta}>
                      {x.owner?.is_verified ? "✓ " : ""}
                      {x.owner?.full_name}
                    </Text>
                    {!!x.location && (
                      <Text style={s.meta}>
                        {x.location}
                        {x.km != null ? " · ~" + Math.round(x.km) + " km" : ""}
                      </Text>
                    )}
                  </View>
                </Pressable>
              </Animated.View>
            )}
          />
          <Text style={[s.text, { textAlign: "center", padding: 10 }]}>
            {data.length} results
          </Text>
        </>
      )}
      <Modal
        visible={!!panel}
        transparent
        onRequestClose={cancel}
        animationType="fade"
      >
        <BlurView intensity={16} style={StyleSheet.absoluteFill} />
        <Pressable
          onPress={cancel}
          style={[StyleSheet.absoluteFill, { backgroundColor: "#10203755" }]}
        />
        <View
          pointerEvents="box-none"
          style={{
            flex: 1,
            justifyContent: "flex-end",
            alignItems: side ? "flex-end" : "stretch",
          }}
        >
          <Animated.View
            entering={
              side ? SlideInRight.duration(250) : SlideInDown.duration(260)
            }
            style={[
              {
                backgroundColor: "white",
                maxHeight: "90%",
                borderTopLeftRadius: 26,
                borderTopRightRadius: 26,
              },
              side && {
                width: "86%",
                height: "100%",
                maxHeight: "100%",
                borderTopRightRadius: 0,
              },
            ]}
          >
            <SafeAreaView style={{ flexShrink: 1, paddingHorizontal: 17 }}>
              <View {...swipe(cancel, side)}>
                {!side && (
                  <View
                    style={{
                      alignSelf: "center",
                      marginTop: 9,
                      width: 46,
                      height: 4,
                      backgroundColor: "#adb3be",
                      borderRadius: 4,
                    }}
                  />
                )}
                <View style={[s.row, { paddingVertical: 12 }]}>
                  <Icon
                    name={side && panel !== "Filter" ? "arrow-back" : "close"}
                    on={() =>
                      side && panel !== "Filter" ? pick("Filter") : cancel()
                    }
                  />
                  <Text style={[s.price, { flex: 1 }]}>{panel}</Text>
                  <Pressable
                    onPress={() =>
                      change(
                        panel === "Filter" ? {} : { ...draft, [panel]: [] },
                      )
                    }
                  >
                    <Text style={[s.text, { color: blue }]}>Reset</Text>
                  </Pressable>
                </View>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 14 }}
              >
                {panel === "Filter" ? (
                  keys.map((k) => (
                    <Pressable style={s.line} key={k} onPress={() => pick(k)}>
                      <Text style={[s.text, { flex: 1 }]}>{k}</Text>
                      <Text
                        numberOfLines={2}
                        style={[s.meta, { maxWidth: "45%" }]}
                      >
                        {draft[k]?.join(", ") ||
                          (k === "Sort" ? "Best Match" : "")}
                      </Text>
                      <Ionicons name="chevron-forward" size={20} />
                    </Pressable>
                  ))
                ) : panel === "Price" ? (
                  <>
                    <Text style={s.heading}>Popular price ranges</Text>
                    <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                      {[
                        ["", "100"],
                        ["100", "500"],
                        ["500", "1000"],
                        ["1000", ""],
                      ].map(([a, b]) => (
                        <Chip
                          key={a}
                          name={
                            a && b
                              ? "GH₵" + a + " – " + b
                              : a
                                ? "GH₵" + a + "+"
                                : "Up to GH₵100"
                          }
                          on={() => range(a, b)}
                        />
                      ))}
                    </ScrollView>
                    <Text style={s.heading}>Choose your price</Text>
                    <View style={s.row}>
                      {[min, max].map((x, i) => (
                        <TextInput
                          key={i}
                          value={x}
                          placeholder={i ? "Max. GH₵" : "Min. GH₵"}
                          keyboardType="decimal-pad"
                          style={[
                            s.text,
                            {
                              flex: 1,
                              borderBottomWidth: 1,
                              paddingVertical: 12,
                            },
                          ]}
                          onChangeText={(t) => {
                            if (/^\d*\.?\d{0,2}$/.test(t))
                              i ? range(min, t) : range(t, max);
                          }}
                        />
                      ))}
                    </View>
                    <Text style={s.heading}>Available inventory</Text>
                    <View
                      onLayout={(e) => measure(e.nativeEvent.layout.width)}
                      {...slide.panHandlers}
                      style={{ paddingVertical: 18 }}
                    >
                      <View
                        pointerEvents="none"
                        style={{
                          height: 105,
                          borderBottomWidth: 3,
                          borderColor: blue,
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "flex-end",
                        }}
                      >
                        {bins.map((n, i) => (
                          <View
                            key={i}
                            style={{
                              width: 5,
                              height: 3 + (92 * n) / Math.max(...bins, 1),
                              backgroundColor:
                                ((i + 1) * ceiling) / 24 < Number(min) ||
                                (i * ceiling) / 24 > Number(max || ceiling)
                                  ? "#bbc0ca"
                                  : blue,
                              borderRadius: 4,
                            }}
                          />
                        ))}
                        {[min || "0", max || String(ceiling)].map((v, i) => (
                          <View
                            key={i}
                            style={{
                              position: "absolute",
                              left:
                                Math.min(1, Number(v) / ceiling) * width - 11,
                              bottom: -13,
                              width: 23,
                              height: 23,
                              borderRadius: 12,
                              backgroundColor: "white",
                              borderColor: blue,
                              borderWidth: 3,
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  </>
                ) : (
                  values(panel).map((v) => (
                    <Pressable style={s.line} key={v} onPress={() => choose(v)}>
                      <Ionicons
                        color={blue}
                        size={24}
                        name={
                          panel === "Sort"
                            ? (draft.Sort?.[0] || sortOptions[0]) === v
                              ? "radio-button-on"
                              : "radio-button-off"
                            : draft[panel]?.includes(v)
                              ? "checkbox"
                              : "square-outline"
                        }
                      />
                      <Text style={[s.text, { flex: 1 }]}>{v}</Text>
                      {panel !== "Sort" && (
                        <Text style={s.meta}>
                          {results(rows, q, { ...draft, [panel]: [v] }).length}
                        </Text>
                      )}
                    </Pressable>
                  ))
                )}
              </ScrollView>
              <Pressable
                disabled={!!max && Number(min) > Number(max)}
                style={{
                  borderRadius: 27,
                  backgroundColor: blue,
                  padding: 16,
                  marginVertical: 12,
                }}
                onPress={() => {
                  apply(draft);
                  cancel();
                }}
              >
                <Text style={[s.text, { color: "white", textAlign: "center" }]}>
                  {max && Number(min) > Number(max)
                    ? "Check price range"
                    : "Show " + preview.length + " results"}
                </Text>
              </Pressable>
            </SafeAreaView>
          </Animated.View>
        </View>
      </Modal>
      <Modal
        visible={live}
        animationType="slide"
        onRequestClose={() => showLive(false)}
      >
        <SafeAreaView style={s.pad}>
          <Icon name="close" on={() => showLive(false)} />
          <Text style={s.heading}>Fixora Live</Text>
          {live && <LiveRooms />}
        </SafeAreaView>
      </Modal>
      <Modal visible={cam} onRequestClose={() => scan(false)}>
        <SafeAreaView style={{ flex: 1 }}>
          <Icon name="close" on={() => scan(false)} />
          <Text style={s.heading}>Scan a product code</Text>
          {cam && (
            <CameraView
              style={{ flex: 1 }}
              onBarcodeScanned={({ data }) => {
                scan(false);
                run(data);
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 7 },
  pad: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
  icon: {
    alignItems: "center",
    justifyContent: "center",
    width: 37,
    height: 40,
  },
  text: { fontFamily: "JakartaSemi", fontSize: 16, color: "#16191e" },
  meta: { fontFamily: "Jakarta", fontSize: 15, color: "#56606c" },
  price: { fontFamily: "JakartaBold", fontSize: 19, color: "#111" },
  heading: { fontFamily: "JakartaBold", fontSize: 20, marginVertical: 12 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#dce0e6",
  },
  tab: { padding: 12, borderBottomWidth: 3, borderBottomColor: "transparent" },
  chip: {
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#9aa0a8",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  photo: {
    width: "40%",
    aspectRatio: 1,
    borderRadius: 17,
    overflow: "hidden",
    backgroundColor: "#f4f5f7",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: 0,
    top: 0,
    backgroundColor: blue,
    color: "white",
    paddingHorizontal: 5,
    borderRadius: 12,
  },
});
