import { Image, Animated } from "react-native";
import { colors } from "../constants/theme";
import {
  useAudienceSize,
  AudienceEditor,
  Audience,
  everyone,
} from "./PromotionAudience";
import {
  ChevronLeft,
  House,
  Info,
  Heart,
  PlayCircle,
  Radio,
  Edit,
  ShoppingBag,
  GraduationCap,
  Briefcase,
  Calendar,
  CreditCard,
  Smartphone,
  LockKeyhole,
} from "lucide-react-native";
import Motion, { SlideInRight } from "react-native-reanimated";
import { useState, useEffect, useMemo, useRef, ReactNode } from "react";
import {
  Text,
  View,
  StyleSheet,
  Modal,
  TextInput,
  FlatList,
  Alert,
  PanResponder,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  ChevronRight,
  Check,
  Plus,
  X,
  Users,
  MessageCircle,
  Eye,
  Target,
  ShieldCheck,
  Image as Photo,
  Settings2,
} from "lucide-react-native";
import LottieView from "lottie-react-native";
import { supabase } from "../supabase";
import { Pressable, ScrollView } from "./TouchFeedback";
import { MediaPreview } from "./MediaPreview";
import { Creative, category, kinds, matching } from "../data/promotion";
const blue = colors.blue,
  ink = colors.ink;

type RecordRow = {
  id: string;
  title: string;
  verdict: string;
  objective: string;
  intent?: string;
  filters?: Audience;
  rate: number;
  days: number;
  decision_note?: string;
  activated?: string;
  reach: number;
  clicks: number;
  area: string;
  audience: string;
};
type Catalog = {
  items?: Creative[];
  history?: RecordRow[];
  personalized: boolean;
  earnings: number;
};
function Dot({ on }: { on: boolean }) {
  return (
    <View style={[s.dot, on && { backgroundColor: blue, borderColor: blue }]}>
      {on && <Check color="white" size={13} strokeWidth={3} />}
    </View>
  );
}
function Option({
  label,
  sub,
  icon,
  on,
  press,
}: {
  label: string;
  sub?: string;
  icon?: ReactNode;
  on: boolean;
  press: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={s.option}
      onPress={press}
    >
      {icon}
      <View style={s.fill}>
        <Text style={s.label}>{label}</Text>
        {!!sub && <Text style={s.meta}>{sub}</Text>}
      </View>
      <Dot on={on} />
    </Pressable>
  );
}
function Thumb({ item, size = 68 }: { item: Creative; size?: number }) {
  return (
    <View style={[s.thumb, { width: size, height: size }]}>
      {item.cover ? (
        <MediaPreview
          uri={item.cover}
          playing={false}
          paused
          muted
          style={{ width: size, height: size }}
        />
      ) : (
        <Photo color={blue} />
      )}
    </View>
  );
}
function Button({
  label,
  press,
  disabled = false,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={[s.button, disabled && { opacity: 0.42 }]}
    >
      <Text style={s.white}>{label}</Text>
    </Pressable>
  );
}
function Sheet({
  title,
  close,
  children,
  action,
  full = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  action?: ReactNode;
  full?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6,
    onPanResponderRelease: (_, g) => {
      if (g.dy > 52 || g.vy > 1) close();
    },
  });
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#07152a66",
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            s.sheet,
            { paddingBottom: Math.max(18, insets.bottom + 10) },
            full && { height: "88%" },
          ]}
        >
          <View {...drag.panHandlers}>
            <View style={s.grip} />
            <View style={s.head}>
              <View style={{ width: 22 }} />
              <Text style={[s.heading, s.fill, { textAlign: "center" }]}>
                {title}
              </Text>
              <Pressable
                hitSlop={12}
                onPress={close}
                accessibilityLabel="Close"
              >
                <X size={21} />
              </Pressable>
            </View>
          </View>
          {children}
          {action && <View style={s.actions}>{action}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const tabs = ["Boost account", "Get sales", "Boost LIVE", "Get leads"];
const options = [
  [
    ["More likes & comments", "Open", Heart],
    ["More video views", "Open", PlayCircle],
    ["More followers", "Profile", Users],
    ["More profile views", "Profile", Eye],
  ],
  [
    ["More product visits", "Open", ShoppingBag],
    ["More service requests", "Open", Briefcase],
    ["More class bookings", "Open", Calendar],
    ["More course visits", "Open", GraduationCap],
  ],
  [
    ["More LIVE viewers", "Open", Radio],
    ["More followers", "Profile", Users],
    ["Promote an announcement", "Open", Calendar],
  ],
  [
    ["More Brelap messages", "Chat", MessageCircle],
    ["More repair enquiries", "Chat", Briefcase],
    ["More product enquiries", "Chat", ShoppingBag],
    ["More course enquiries", "Chat", GraduationCap],
  ],
] as const;
const allowed = [
  [["Posts", "Videos"], ["Videos"], [], []],
  [["Products"], ["Services"], ["Classes"], ["Courses"]],
  [["Live"], ["Live", "Upcoming"], ["Upcoming"]],
  [[], ["Services"], ["Products"], ["Courses", "Classes"]],
];
function initialChoice(c: Creative) {
  const k = category(c);
  if (k === "Live" || k === "Upcoming") return [2, k === "Live" ? 0 : 2];
  const sale = allowed[1].findIndex((a) => a.includes(k));
  return sale >= 0 ? [1, sale] : [0, k === "Videos" ? 1 : 0];
}
function Loader() {
  const d = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(d, {
          toValue: 1,
          duration: 460,
          useNativeDriver: true,
        }),
        Animated.timing(d, {
          toValue: 0,
          duration: 460,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [d]);
  return (
    <View
      style={{
        height: 42,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {[blue, colors.accent].map((c, i) => (
        <Animated.View
          key={c}
          style={{
            height: 12,
            width: 12,
            borderRadius: 6,
            backgroundColor: c,
            transform: [
              {
                translateX: d.interpolate({
                  inputRange: [0, 1],
                  outputRange: i ? [1, -13] : [-1, 13],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}
function Slider({
  title,
  values,
  value,
  change,
  format,
}: {
  title: string;
  values: number[];
  value: number;
  change: (n: number) => void;
  format: (n: number) => string;
}) {
  const [w, width] = useState(0),
    start = useRef(0);
  const step = Math.max(1, values.length - 1),
    pos = Math.max(0, values.indexOf(value));
  const adjust = (x: number) => {
    if (w > 20)
      change(
        values[
          Math.min(
            values.length - 1,
            Math.max(0, Math.round(((x - 10) / (w - 20)) * step)),
          )
        ],
      );
  };
  return (
    <View style={{ gap: 5, marginTop: 12 }}>
      <Text style={s.label}>{title}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          change(
            values[
              Math.min(
                values.length - 1,
                Math.max(
                  0,
                  pos + (e.nativeEvent.actionName === "increment" ? 1 : -1),
                ),
              )
            ],
          )
        }
        onLayout={(e) => width(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          start.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          adjust(e.nativeEvent.locationX);
        }}
        onResponderMove={(e) => adjust(e.nativeEvent.pageX - start.current)}
        style={{ height: 54 }}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Text
            style={[
              s.small,
              {
                marginLeft: Math.max(
                  0,
                  Math.min(w - 85, ((w - 20) * pos) / step - 8),
                ),
              },
            ]}
          >
            {format(value)} ✎
          </Text>
          <View
            style={{
              marginTop: 15,
              height: 3,
              backgroundColor: "#e5e5e5",
              borderRadius: 3,
            }}
          >
            <View
              style={{
                width: ((w - 20) * pos) / step + 10,
                height: 3,
                backgroundColor: blue,
              }}
            />
            <View
              style={{
                position: "absolute",
                left: Math.max(0, ((w - 20) * pos) / step),
                top: -9,
                height: 21,
                width: 21,
                borderRadius: 13,
                backgroundColor: "white",
                elevation: 5,
                shadowColor: "#000",
                shadowOpacity: 0.2,
                shadowRadius: 4,
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
function Picker({
  items,
  selected,
  close,
  save,
}: {
  items: Creative[];
  selected: Creative[];
  close: () => void;
  save: (v: Creative[]) => void;
}) {
  const [rows, set] = useState(selected),
    [kind, filter] = useState("All"),
    [q, search] = useState("");
  function toggle(x: Creative) {
    if (rows.some((r) => r.id === x.id)) set(rows.filter((r) => r.id !== x.id));
    else if (rows.length < 10) set([...rows, x]);
    else Alert.alert("Choose up to 10 creatives");
  }
  return (
    <Modal animationType="none" onRequestClose={close}>
      <Motion.View entering={SlideInRight.duration(240)} style={{ flex: 1 }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
          <View style={[s.head, { paddingHorizontal: 16 }]}>
            <Pressable hitSlop={14} onPress={close}>
              <ChevronLeft />
            </Pressable>
            <Text style={s.heading}>Promotable content</Text>
            <Info
              onPress={() =>
                Alert.alert(
                  "Select creatives",
                  "Choose up to ten eligible items. Each has its own budget and review. Change your goal to see other content types.",
                )
              }
            />
          </View>
          <View>
            <ScrollView
              horizontal
              contentContainerStyle={{ gap: 8, padding: 12 }}
              showsHorizontalScrollIndicator={false}
            >
              {kinds.map((k) => (
                <Pressable
                  key={k}
                  style={[
                    s.chip,
                    {
                      borderRadius: 22,
                      backgroundColor: kind === k ? ink : "#f5f5f5",
                    },
                  ]}
                  onPress={() => filter(k)}
                >
                  <Text style={[s.small, kind === k && { color: "white" }]}>
                    {k}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <TextInput
            value={q}
            placeholder="Search your content"
            onChangeText={search}
            style={[s.input, { marginHorizontal: 12 }]}
          />
          <FlatList
            numColumns={3}
            data={matching(items, kind, q)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={s.empty}>
                No eligible items for this goal and category.
              </Text>
            }
            keyExtractor={(x) => x.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => toggle(item)}
                style={{
                  width: "33.33%",
                  aspectRatio: 0.76,
                  borderWidth: 1,
                  borderColor: "white",
                  backgroundColor: "#eee",
                }}
              >
                {item.cover ? (
                  <MediaPreview
                    uri={item.cover}
                    playing={false}
                    paused
                    style={StyleSheet.absoluteFill}
                  />
                ) : (
                  <View style={{ padding: 9 }}>
                    <Text style={s.label} numberOfLines={4}>
                      {item.title}
                    </Text>
                  </View>
                )}
                <View style={{ position: "absolute", top: 8, right: 8 }}>
                  <Dot on={rows.some((r) => r.id === item.id)} />
                </View>
                <Text
                  style={{
                    position: "absolute",
                    bottom: 0,
                    width: "100%",
                    padding: 6,
                    color: "white",
                    backgroundColor: "#0007",
                    fontSize: 11,
                    fontFamily: "JakartaSemi",
                  }}
                  numberOfLines={2}
                >
                  {category(item)} · {item.title}
                </Text>
              </Pressable>
            )}
          />
          <View>
            <ScrollView
              horizontal
              contentContainerStyle={{ padding: 10, gap: 6 }}
            >
              {rows.map((x) => (
                <Pressable key={x.id} onPress={() => toggle(x)}>
                  <Thumb item={x} size={52} />
                  <View style={s.tick}>
                    <X size={11} color="white" />
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <View style={s.footer}>
            <Text style={[s.label, s.fill]}>{rows.length}/10 selected</Text>
            <Button
              label="Confirm"
              disabled={!rows.length}
              press={() => save(rows)}
            />
          </View>
        </SafeAreaView>
      </Motion.View>
    </Modal>
  );
}
type Panel =
  | "Select"
  | "Audience"
  | "Review"
  | "Settings"
  | "History"
  | "Rules"
  | "Sent"
  | "Payment"
  | "Global"
  | "Help"
  | "Security"
  | "Profile"
  | "Card"
  | "Mobile"
  | "Price"
  | "Goal"
  | "Budget";
export function Promotion({
  initial,
  close,
}: {
  initial?: string;
  close: () => void;
}) {
  const [data, set] = useState<Catalog>(),
    [error, fail] = useState(false),
    [version, reload] = useState(0);
  const [panel, show] = useState<Panel>(),
    [pay, payment] = useState<RecordRow>(),
    [tab, group] = useState(0),
    [index, choose] = useState(0),
    [ids, pick] = useState<string[]>(initial ? [initial] : []),
    [daily, rate] = useState(5),
    [days, length] = useState(1),
    [audience, target] = useState(everyone),
    [prefs, personal] = useState(everyone),
    [global, world] = useState(true),
    [draft, wide] = useState(true),
    [rights, accept] = useState(false),
    [terms, agree] = useState(false),
    [pending, wait] = useState(false);
  const launched = useRef(false),
    locked = useRef(false);
  useEffect(() => {
    let alive = true;
    fail(false);
    supabase.rpc("campaign", { op: "mine" }).then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        fail(true);
        return;
      }
      if (!launched.current) {
        launched.current = true;
        const c = data.items?.find((x: Creative) => x.id === initial);
        if (c) {
          const [g, i] = initialChoice(c);
          group(g);
          choose(i);
        }
      }
      set(data);
    });
    return () => {
      alive = false;
    };
  }, [version]);
  const items = data?.items || [],
    matches = allowed[tab][index],
    eligible = items.filter(
      (x) => !matches.length || matches.includes(category(x)),
    ),
    selected = eligible.filter((x) => ids.includes(x.id)),
    live = selected.some((x) => x.kind === "Live"),
    duration = live ? 1 : days,
    total = daily * duration * selected.length,
    [intent, goal] = options[tab][index],
    desc = audience.name || (global ? "Global audience" : "Ghana");
  const filters = audience.name
    ? audience
    : global
      ? everyone
      : { ...everyone, name: "Ghana", places: ["Ghana"] };
  const size = useAudienceSize(filters);
  function exit() {
    show(undefined);
  }
  function reset() {
    if (
      !rights &&
      !terms &&
      daily === 5 &&
      days === 1 &&
      !audience.name &&
      ids.join("") === (initial || "")
    )
      return close();
    Alert.alert("Discard changes?", "Your unsent changes will be lost.", [
      { text: "Cancel" },
      { text: "Discard", style: "destructive", onPress: close },
    ]);
  }
  function change(g: number, i: number) {
    group(g);
    choose(i);
    accept(false);
    agree(false);
  }
  async function submit() {
    if (!total || locked.current || !rights || !terms) return;
    locked.current = true;
    wait(true);
    try {
      const { error } = await supabase.rpc("promote_selection", {
        items: selected.map((x) => x.id),
        goal,
        action_name: intent,
        filters,
        duration,
        daily,
      });
      if (error) throw error;
      show("Sent");
      accept(false);
      agree(false);
      reload((n) => n + 1);
    } catch (e: any) {
      Alert.alert(
        "Could not submit",
        e?.message || "Check your connection and retry.",
      );
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  const creative = (
    <View>
      <Pressable style={s.head} onPress={() => show("Select")}>
        <Text style={s.title}>Select creatives</Text>
        <View style={[s.row, { gap: 2 }]}>
          <Text style={s.label}>
            {selected.length} creative{selected.length === 1 ? "" : "s"}
          </Text>
          <ChevronRight size={16} />
        </View>
      </Pressable>
      {error ? (
        <Text onPress={() => reload((n) => n + 1)} style={s.warning}>
          Unable to load content · Retry
        </Text>
      ) : !data ? (
        <Loader />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 9, paddingBottom: 5 }}
        >
          {selected.map((x) => (
            <Pressable key={x.id} onPress={() => show("Select")}>
              <Thumb item={x} size={84} />
              <View style={s.tick}>
                <Check size={12} color="white" />
              </View>
              {x.kind === "Live" && (
                <Text
                  style={{
                    position: "absolute",
                    top: 4,
                    left: 3,
                    color: "white",
                    backgroundColor: colors.accent,
                    fontSize: 10,
                    padding: 2,
                  }}
                >
                  LIVE
                </Text>
              )}
            </Pressable>
          ))}
          {eligible
            .filter((x) => !ids.includes(x.id))
            .slice(0, Math.max(0, 2 - selected.length))
            .map((x) => (
              <Pressable
                key={x.id}
                onPress={() => pick([...selected.map((y) => y.id), x.id])}
              >
                <Thumb item={x} size={84} />
              </Pressable>
            ))}
          <Pressable
            accessibilityLabel="Choose creatives"
            style={[s.thumb, { width: 84, height: 84 }]}
            onPress={() => show("Select")}
          >
            <Plus size={25} color="#888" />
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
  const prices = (
    <View style={s.card}>
      <Text style={s.title}>Price details</Text>
      {[
        ["Subtotal", "GH₵" + total],
        ["Tax", "Calculated at checkout"],
        ["Credits", "None applied"],
        ["Total budget", "GH₵" + total],
      ].map(([a, b], i) => (
        <View
          key={a}
          style={[
            s.head,
            i === 3 && { borderTopWidth: 0.5, borderColor: "#ddd" },
          ]}
        >
          <Text style={s.label}>{a}</Text>
          <Text style={i === 3 ? s.title : s.label}>{b}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f1eaff" }}>
      <View style={[s.row, { paddingHorizontal: 17, height: 48 }]}>
        <Pressable accessibilityLabel="Back" hitSlop={12} onPress={reset}>
          <ChevronLeft size={24} />
        </Pressable>
        <Text
          style={[s.heading, s.fill, { textAlign: "center", marginTop: 0 }]}
        >
          Promote
        </Text>
        <Pressable
          hitSlop={12}
          accessibilityLabel="Promotion centre"
          onPress={() => {
            reload((n) => n + 1);
            show("History");
          }}
        >
          <House size={21} />
        </Pressable>
      </View>
      <View style={[s.row, { paddingHorizontal: 23, paddingBottom: 8 }]}>
        <View style={s.fill}>
          <Text style={[s.title, { fontSize: 17, lineHeight: 22 }]}>
            Reach more people on Brelap
          </Text>
          <Text style={[s.meta, { marginTop: 5, color: ink }]}>
            Promote your work to the right audience.
          </Text>
        </View>
        <Image
          resizeMode="contain"
          source={require("../assets/gifts/Rocket.png")}
          style={{ width: 92, height: 82 }}
        />
      </View>
      <View style={{ flex: 1, backgroundColor: "#f5f5f5" }}>
        <View
          style={{
            height: 51,
            backgroundColor: "#f1eaff",
            position: "absolute",
            width: "100%",
          }}
        />
        <ScrollView
          contentContainerStyle={{ paddingBottom: 15, paddingTop: 5, gap: 8 }}
        >
          <View style={s.card}>
            <Pressable style={s.row} onPress={() => show("Goal")}>
              <Text style={s.title}>Choose your goal</Text>
              <Info size={13} color="#777" />
            </Pressable>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 5, paddingVertical: 9 }}
            >
              {tabs.map((t, i) => (
                <Pressable
                  key={t}
                  style={[
                    s.tab,
                    i === tab && {
                      borderColor: blue,
                      backgroundColor: "white",
                    },
                  ]}
                  onPress={() => change(i, 0)}
                >
                  <Text style={[s.small, i === tab && { color: blue }]}>
                    {t}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {options[tab].map(([label, , Icon], i) => (
              <Option
                key={label}
                icon={<Icon size={19} color="#111" />}
                label={label}
                on={i === index}
                press={() => change(tab, i)}
              />
            ))}
            {tab === 2 && (
              <Text style={s.warning}>
                Promote an upcoming announcement before the event, or select an
                active stream. Live delivery stops when the broadcast ends.
              </Text>
            )}
          </View>
          {tab === 0 && (
            <View style={[s.card, { paddingTop: 4 }]}>{creative}</View>
          )}
          <View style={s.card}>
            <Text style={s.title}>Custom promotion</Text>
            <Text style={s.meta}>Results are estimates</Text>
            <View
              style={{
                backgroundColor: "#f8f8f8",
                padding: 14,
                borderRadius: 6,
                marginVertical: 9,
              }}
            >
              <Text style={s.big}>
                {size || "…"} <Text style={s.meta}>eligible members</Text>
              </Text>
              <Text style={s.meta}>
                {size === "—"
                  ? "Insufficient data for a forecast"
                  : intent + " · Delivery varies"}
              </Text>
            </View>
            {tab !== 0 && creative}
            <Pressable style={s.row} onPress={() => show("Help")}>
              <Text style={s.meta}>Define your audience</Text>
              <Info size={13} color="#777" />
            </Pressable>
            <Option
              icon={null}
              label="Default audience (Brelap chooses for you)"
              on={!audience.name}
              press={() => target(everyone)}
            />
            {!audience.name && (
              <Pressable
                style={[
                  s.row,
                  { padding: 12, backgroundColor: "#f3f3f3", borderRadius: 8 },
                ]}
                onPress={() => {
                  wide(global);
                  show("Global");
                }}
              >
                <Target size={18} />
                <Text style={[s.label, s.fill]}>
                  Global audience: {global ? "on" : "off"}
                </Text>
                <Edit size={17} />
              </Pressable>
            )}
            <Pressable
              style={[s.head, { borderBottomWidth: 0.5, borderColor: "#ddd" }]}
              onPress={() => show("Audience")}
            >
              <Text style={s.label}>{audience.name || "Create your own"}</Text>
              <ChevronRight size={16} />
            </Pressable>
            <Pressable
              style={[s.row, { marginTop: 14 }]}
              onPress={() => show("Budget")}
            >
              <Text style={s.meta}>Set budget and duration</Text>
              <Info size={13} />
            </Pressable>
            <Slider
              title="Daily budget per creative"
              values={[5, 10, 25, 50]}
              value={daily}
              change={rate}
              format={(v) => "GH₵" + v}
            />
            <Text style={s.warning}>
              {daily === 5
                ? "A low budget may limit delivery. Results are not guaranteed."
                : "Each creative gets the selected daily budget."}
            </Text>
            {live ? (
              <Text style={s.label}>
                Duration · Until the Live ends, up to one day
              </Text>
            ) : (
              <Slider
                title="Duration"
                values={[1, 3, 7, 14]}
                value={duration}
                change={length}
                format={(v) => (v === 1 ? "1 day" : v + " days")}
              />
            )}
          </View>
          <View style={s.card}>
            <View style={s.head}>
              <Text style={s.title}>Pay with</Text>
              <Text
                style={{
                  color: "#00866b",
                  fontFamily: "JakartaSemi",
                  fontSize: 12,
                }}
                onPress={() => show("Security")}
              >
                Payment safety ›
              </Text>
            </View>
            {["Credit or debit card", "Mobile money"].map((t, i) => (
              <Pressable
                key={t}
                style={s.option}
                onPress={() => show(i ? "Mobile" : "Card")}
              >
                {i ? <Smartphone size={19} /> : <CreditCard size={19} />}
                <Text style={[s.label, s.fill]}>{t}</Text>
                <Text style={s.meta}>Paused</Text>
                <ChevronRight size={16} />
              </Pressable>
            ))}
          </View>
          {prices}
          <View style={s.card}>
            <Text style={s.title}>Terms</Text>
            {[
              "I agree to Brelap’s advertising rules and have permission to use this content, including music and images.",
              "I understand each creative is reviewed separately. Approval alone does not charge me or start delivery.",
            ].map((t, i) => (
              <Pressable
                style={[
                  s.row,
                  { alignItems: "flex-start", paddingVertical: 10 },
                ]}
                key={i}
                onPress={() => (i ? agree(!terms) : accept(!rights))}
              >
                <Dot on={i ? terms : rights} />
                <Text style={[s.label, s.fill, { lineHeight: 21 }]}>{t}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => show("Rules")} style={s.option}>
              <ShieldCheck size={18} />
              <Text style={s.label}>Advertising guidelines</Text>
            </Pressable>
            <Pressable style={s.option} onPress={() => show("Settings")}>
              <Settings2 size={18} />
              <Text style={s.label}>Ad privacy settings</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
      <View style={s.footer}>
        <Pressable
          style={[s.row, s.fill, { gap: 2 }]}
          onPress={() => show("Price")}
        >
          <Text style={s.heading}>Total {total ? "GH₵" + total : "–"}</Text>
          <ChevronRight size={18} />
        </Pressable>
        <Button
          label={total ? "Review" : "Select"}
          disabled={!data || (!!total && (!terms || !rights))}
          press={() => show(total ? "Review" : "Select")}
        />
      </View>
      {panel === "Select" && (
        <Picker
          items={items}
          selected={selected}
          close={exit}
          save={(rows) => {
            const c = rows.find((x) => !eligible.includes(x));
            if (c) {
              const [g, i] = initialChoice(c);
              if (rows.every((x) => allowed[g][i].includes(category(x))))
                change(g, i);
              else {
                Alert.alert(
                  "Mixed content",
                  "Use the message goal for this combination of content types?",
                  [
                    { text: "Cancel" },
                    {
                      text: "Use messages",
                      onPress: () => {
                        change(3, 0);
                        pick(rows.map((x) => x.id));
                        exit();
                      },
                    },
                  ],
                );
                return;
              }
            }
            pick(rows.map((x) => x.id));
            exit();
          }}
        />
      )}
      {panel === "Audience" && (
        <AudienceEditor
          value={audience}
          save={(v) => {
            target(v);
            exit();
          }}
          close={exit}
        />
      )}
      {panel === "Profile" && (
        <AudienceEditor
          personal
          value={prefs}
          save={() => show("Settings")}
          close={() => show("Settings")}
        />
      )}
      {panel === "Global" && (
        <Sheet
          title="Global audience"
          close={exit}
          action={
            <Button
              label="Save"
              press={() => {
                world(draft);
                exit();
              }}
            />
          }
        >
          <Text style={s.meta}>
            When enabled, Brelap can show your promotion across countries. Turn
            it off to match Ghana in members’ profile locations.
          </Text>
          <View style={s.option}>
            <Target size={18} />
            <Text style={[s.label, s.fill]}>Global audience</Text>
            <Switch value={draft} onValueChange={wide} />
          </View>
        </Sheet>
      )}
      {panel === "Help" && (
        <Sheet title="Define your audience" close={exit}>
          <ScrollView>
            <Text style={s.title}>Default audience</Text>
            <Text style={s.label}>
              Brelap selects eligible members according to your settings,
              accounting for previous engagement and interests where allowed.
            </Text>
            <Text style={s.heading}>Create your own</Text>
            <Text style={s.label}>
              Choose up to 20 locations and optional age, gender and interest
              filters. Only members who opt in and match your selections are
              eligible.
            </Text>
            <Text
              style={[s.link, { paddingVertical: 16 }]}
              onPress={() => show("Audience")}
            >
              Create an audience
            </Text>
          </ScrollView>
        </Sheet>
      )}
      {panel === "Goal" && (
        <Sheet title="Choose your goal" close={exit}>
          <Text style={s.label}>
            Your goal sets the ad destination. Views and sales open your
            selected content. Follower campaigns open your profile. Leads open
            Brelap chat. Customers decide whether to follow, buy or contact you.
          </Text>
        </Sheet>
      )}
      {panel === "Budget" && (
        <Sheet title="Budget & duration" close={exit}>
          <Text style={s.label}>
            Drag the sliders to choose an available daily rate and number of
            days. Each item is reviewed independently. Your total is the daily
            rate × days × selected creatives.
          </Text>
        </Sheet>
      )}
      {panel === "Price" && (
        <Sheet title="Total budget" close={exit}>
          {prices}
        </Sheet>
      )}
      {(panel === "Card" || panel === "Mobile") && (
        <Sheet
          title={panel === "Card" ? "Credit or debit card" : "Mobile money"}
          close={exit}
        >
          <Text style={s.warning}>
            Checkout is paused. Payment will be available through Paystack after
            approval and integration.
          </Text>
          <Pressable style={s.option} onPress={() => show("Security")}>
            <ShieldCheck color="#009f83" />
            <Text style={s.link}>Payment safety</Text>
          </Pressable>
        </Sheet>
      )}
      {panel === "Security" && (
        <Sheet
          title="Payment safety"
          close={exit}
          action={<Button label="Got it" press={exit} />}
        >
          <ScrollView>
            <ShieldCheck
              color="#009f83"
              size={54}
              style={{ alignSelf: "center", marginVertical: 16 }}
            />
            {[
              "Keep card details private",
              "Verify the amount",
              "Protect your account",
            ].map((t, i) => (
              <View key={t} style={s.option}>
                <LockKeyhole color="#009f83" size={18} />
                <View style={s.fill}>
                  <Text style={s.title}>{t}</Text>
                  <Text style={s.meta}>
                    {
                      [
                        "Brelap does not collect card numbers on this screen.",
                        "Check the total and currency before authorising any future payment.",
                        "Never share one-time codes, wallet PINs or passwords in chat.",
                      ][i]
                    }
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </Sheet>
      )}
      {panel === "Review" && (
        <Sheet
          title="Confirm promotion"
          close={() => {
            if (!pending) exit();
          }}
          action={
            <Button
              disabled={pending}
              label={pending ? "Submitting…" : "Submit for review"}
              press={submit}
            />
          }
        >
          <ScrollView>
            {selected.map((x) => (
              <View key={x.id} style={s.option}>
                <Thumb item={x} />
                <View style={s.fill}>
                  <Text style={s.link}>Sponsored · {category(x)}</Text>
                  <Text style={s.label} numberOfLines={2}>
                    {x.title}
                  </Text>
                </View>
              </View>
            ))}
            <Text style={s.title}>{intent}</Text>
            <Text style={s.meta}>
              {desc} · GH₵{daily} × {duration} days × {selected.length}{" "}
              creatives
            </Text>
            <Text style={s.heading}>GH₵{total}</Text>
            <Text style={s.meta}>Payment is paused. No charge today.</Text>
            {pending && (
              <Modal transparent animationType="fade" onRequestClose={() => {}}>
                <View
                  style={{
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      backgroundColor: "#181818ee",
                      padding: 22,
                      borderRadius: 14,
                      alignItems: "center",
                    }}
                  >
                    <Loader />
                    <Text style={s.white}>Submitting…</Text>
                  </View>
                </View>
              </Modal>
            )}
          </ScrollView>
        </Sheet>
      )}
      {panel === "Sent" && (
        <Sheet
          title="Submitted for review"
          close={exit}
          action={
            <Button press={() => show("History")} label="View campaigns" />
          }
        >
          <LottieView
            autoPlay
            loop
            source={require("../design/lottie/alerts.json")}
            style={{ height: 130 }}
          />
          <Text style={s.meta}>
            We’ll notify you of the decision. No payment has been taken. Your ad
            is not running.
          </Text>
        </Sheet>
      )}
      {panel === "Rules" && (
        <Sheet title="Advertising guidelines" close={exit}>
          <ScrollView>
            <Text style={s.label}>
              Use real prices, accurate descriptions and media you have
              permission to use. Disclose AI-generated content.
            </Text>
            <Text style={s.warning}>
              We decline scams, illegal goods, counterfeit items, unsafe
              services, impersonation, misleading claims and rights violations.
            </Text>
            <Text style={s.meta}>
              Reviewers check your content and destination. If declined, read
              the reason under Campaigns, correct the item and submit again.
              Approved ads need verified payment before delivery and carry a
              Sponsored label. Results are not guaranteed.
            </Text>
          </ScrollView>
        </Sheet>
      )}
      {panel === "Settings" && (
        <Sheet title="Ad privacy" close={exit}>
          <View style={s.option}>
            <Text style={[s.label, s.fill]}>Personalised ads</Text>
            <Switch
              value={!!data?.personalized}
              onValueChange={async (v) => {
                const { error } = await supabase.rpc("campaign", {
                  op: v ? "personalized" : "general",
                });
                if (error) Alert.alert("Could not save");
                else reload((n) => n + 1);
              }}
            />
          </View>
          <Text
            style={[s.link, { paddingVertical: 14 }]}
            onPress={async () => {
              const { data, error } = await supabase.rpc("ad_preferences");
              if (error) return Alert.alert("Could not load preferences");
              personal({
                ...everyone,
                gender: data.gender || "All",
                ages: data.age && data.age !== "All" ? [data.age] : [],
                topics: data.topics || [],
              });
              show("Profile");
            }}
          >
            Manage optional age, gender and interests
          </Text>
          <Text style={s.meta}>
            Allow Brelap to use your profile area and the last 30 days of
            product views and lesson activity to choose ads. Turn this off to
            see general ads only. Private chats are excluded. Advertisers see
            aggregate reach and clicks. Tap Sponsored to hide an ad.
          </Text>
        </Sheet>
      )}
      {panel === "History" && (
        <Sheet full title="Campaigns" close={exit}>
          <ScrollView>
            {data && (
              <Text style={s.meta}>
                Course revenue · GH₵{Number(data.earnings).toFixed(2)}
              </Text>
            )}
            {error ? (
              <Text style={s.warning}>Could not refresh campaigns.</Text>
            ) : (
              data &&
              !data.history?.length && (
                <Text style={s.empty}>No campaigns yet</Text>
              )
            )}
            {data?.history?.map((h) => (
              <View key={h.id} style={s.record}>
                <Text style={s.link}>
                  {h.verdict === "Approved"
                    ? h.activated
                      ? Date.parse(h.activated) + h.days * 86400000 > Date.now()
                        ? "Active"
                        : "Ended"
                      : "Approved · awaiting payment"
                    : h.verdict}
                </Text>
                <Text style={s.label}>{h.title}</Text>
                <Text style={s.meta}>
                  {h.intent || h.objective} · {h.audience} ·{" "}
                  {h.filters?.name || h.area || "All areas"}
                  {"\n"}GH₵{h.rate * h.days} · {h.days} days{"\n"}
                  {h.reach} people reached · {h.clicks} unique clicks
                </Text>
                {h.decision_note && (
                  <Text style={s.label}>{h.decision_note}</Text>
                )}
                {h.verdict === "Approved" && !h.activated && (
                  <Button
                    label="Review payment"
                    press={() => {
                      payment(h);
                      show("Payment");
                    }}
                  />
                )}
              </View>
            ))}
          </ScrollView>
        </Sheet>
      )}
      {panel === "Payment" && pay && (
        <Sheet
          title="Payment summary"
          close={() => show("History")}
          action={
            <Button label="Back to campaigns" press={() => show("History")} />
          }
        >
          <Text style={s.label}>{pay.title}</Text>
          <Text style={s.big}>GH₵{pay.rate * pay.days}</Text>
          <Text style={s.meta}>
            GH₵{pay.rate} per day × {pay.days} days. Checkout is paused. No
            charge or ad delivery until payment is available and confirmed.
          </Text>
        </Sheet>
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    gap: 10,
  },
  heading: {
    fontFamily: "JakartaBold",
    fontSize: 16,
    color: ink,
    marginTop: 0,
  },
  title: { fontFamily: "JakartaBold", fontSize: 14, color: ink },
  big: { fontFamily: "JakartaBold", fontSize: 18, color: ink },
  label: { fontFamily: "Jakarta", fontSize: 14, color: ink },
  meta: {
    fontFamily: "Jakarta",
    fontSize: 13,
    lineHeight: 20,
    color: "#637089",
  },
  small: { fontFamily: "JakartaSemi", fontSize: 11, color: "#45516a" },
  link: { fontFamily: "JakartaBold", color: blue, fontSize: 13 },
  fill: { flex: 1 },
  button: {
    backgroundColor: blue,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 30,
    minWidth: 125,
    alignItems: "center",
  },
  white: { fontFamily: "JakartaBold", color: "white", fontSize: 15 },
  dot: {
    borderRadius: 11,
    borderWidth: 1.4,
    borderColor: "#c6cedc",
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  tick: {
    position: "absolute",
    top: 5,
    right: 5,
    borderRadius: 16,
    padding: 3,
    backgroundColor: blue,
  },
  card: {
    backgroundColor: "white",
    marginHorizontal: 8,
    padding: 16,
    gap: 6,
    borderRadius: 8,
  },
  tab: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 0.7,
    borderColor: "transparent",
    backgroundColor: "#f6f6f6",
  },
  rail: { flexDirection: "row", gap: 8, paddingVertical: 12 },
  thumb: {
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: "#eff2f7",
    alignItems: "center",
    justifyContent: "center",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    gap: 10,
    borderBottomColor: "#f0f2f7",
    borderBottomWidth: 0,
  },
  footer: {
    backgroundColor: "white",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 21,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: "#e6ebf5",
  },
  sheet: {
    backgroundColor: "white",
    maxHeight: "90%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
  },
  grip: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 6,
    backgroundColor: "#c7cdd8",
    marginTop: 0,
  },
  actions: { paddingTop: 16 },
  chip: {
    backgroundColor: "#f4f6fa",
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "transparent",
    minWidth: 52,
    alignItems: "center",
  },
  selected: { borderColor: blue, backgroundColor: "#eef5ff" },
  input: {
    paddingHorizontal: 13,
    minHeight: 48,
    backgroundColor: "#f2f5f8",
    borderRadius: 14,
    marginVertical: 8,
  },
  empty: { paddingVertical: 44, textAlign: "center", color: "#62718b" },
  warning: {
    fontFamily: "Jakarta",
    color: "#7c5412",
    lineHeight: 20,
    backgroundColor: "#fff6e6",
    padding: 13,
    borderRadius: 14,
    marginVertical: 12,
  },
  record: {
    padding: 16,
    backgroundColor: "#f5f8fc",
    borderRadius: 8,
    gap: 9,
    marginVertical: 9,
  },
});
