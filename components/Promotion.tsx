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
  ArrowLeft,
  History,
  ChevronRight,
  Check,
  Plus,
  X,
  Users,
  MessageCircle,
  Eye,
  Target,
  Search,
  ShieldCheck,
  Image as Photo,
  Wallet,
  MapPin,
  Settings2,
} from "lucide-react-native";
import LottieView from "lottie-react-native";
import { supabase } from "../supabase";
import { Pressable, ScrollView } from "./TouchFeedback";
import { MediaPreview } from "./MediaPreview";
import {
  Creative,
  category,
  kinds,
  matching,
  openGoal,
} from "../data/promotion";
const blue = "#1269ed",
  ink = "#131d31";
type Goal = "Open" | "Chat" | "Profile";
type Budget = { daily: number; duration: number };
type Audience = { segment: string; place: string };
type RecordRow = {
  id: string;
  title: string;
  verdict: string;
  objective: string;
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
              <Text style={s.heading}>{title}</Text>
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
function Choose({
  items,
  selected,
  select,
  close,
}: {
  items: Creative[];
  selected?: Creative;
  select: (x: Creative) => void;
  close: () => void;
}) {
  const [kind, filter] = useState("All"),
    [q, search] = useState(""),
    [choice, set] = useState(selected);
  const rows = useMemo(() => matching(items, kind, q), [items, kind, q]);
  return (
    <Sheet
      title="Select content"
      full
      close={close}
      action={
        <Button
          label={choice ? "Use selected item" : "Select one item"}
          disabled={!choice}
          press={() => choice && select(choice)}
        />
      }
    >
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.rail}
        >
          {kinds.map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                filter(k);
                search("");
                set(undefined);
              }}
              style={[s.chip, kind === k && s.selected]}
            >
              <Text style={[s.small, kind === k && s.link]}>{k}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View style={[s.input, s.row]}>
        <Search size={18} color="#687289" />
        <TextInput
          style={s.fill}
          placeholder="Search your published content"
          value={q}
          onChangeText={(v) => {
            search(v);
            set(undefined);
          }}
        />
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={rows}
        keyExtractor={(x) => x.id}
        initialNumToRender={6}
        extraData={choice}
        ListEmptyComponent={
          <Text style={s.empty}>
            No eligible {kind === "All" ? "items" : kind.toLowerCase()} here.
            Only your available public content can be promoted.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => set(item)} style={s.option}>
            <Thumb item={item} />
            <View style={s.fill}>
              <Text style={s.meta}>{category(item)}</Text>
              <Text style={s.label} numberOfLines={2}>
                {item.title}
              </Text>
            </View>
            <Dot on={choice?.id === item.id} />
          </Pressable>
        )}
      />
    </Sheet>
  );
}
function AudienceSheet({
  value,
  save,
  close,
}: {
  value: Audience;
  save: (v: Audience) => void;
  close: () => void;
}) {
  const [segment, choose] = useState(value.segment),
    [place, area] = useState(value.place);
  const towns = useMemo(() => {
    if (place.trim().length < 2) return [];
    const matches = new Set<string>();
    for (const [name] of require("../assets/ghana-places.json")) {
      if (name.toLowerCase().startsWith(place.trim().toLowerCase()))
        matches.add(name);
      if (matches.size === 5) break;
    }
    return Array.from(matches);
  }, [place]);
  return (
    <Sheet
      title="Choose your audience"
      close={() => {
        if (segment !== value.segment || place !== value.place)
          Alert.alert(
            "Discard changes?",
            "Your previous settings will be kept.",
            [
              { text: "Keep editing" },
              { text: "Discard", style: "destructive", onPress: close },
            ],
          );
        else close();
      }}
      action={
        <Button
          label="Save audience"
          press={() => save({ segment, place: place.trim() })}
        />
      }
    >
      <ScrollView>
        {["Everyone", "Shoppers", "Learners"].map((name, i) => (
          <Option
            key={name}
            label={name}
            sub={
              [
                "All eligible Brelap members",
                "Viewed products in the past 30 days",
                "Studied a lesson in the past 30 days",
              ][i]
            }
            on={segment === name}
            press={() => choose(name)}
          />
        ))}
        <Text style={s.heading}>Location</Text>
        <View style={[s.input, s.row]}>
          <MapPin size={19} />
          <TextInput
            maxLength={70}
            style={s.fill}
            value={place}
            onChangeText={area}
            placeholder="All areas"
          />
          {!!place && (
            <Pressable onPress={() => area("")}>
              <X size={18} />
            </Pressable>
          )}
        </View>
        {towns.map((t) => (
          <Pressable style={s.option} key={t} onPress={() => area(t)}>
            <Text style={s.label}>{t}</Text>
          </Pressable>
        ))}
        <Text style={s.meta}>
          Selecting an area or interest limits delivery to members who allow
          personalised ads. Brelap uses the area in their profile.
        </Text>
      </ScrollView>
    </Sheet>
  );
}
function BudgetSheet({
  value,
  save,
  close,
  live,
}: {
  value: Budget;
  save: (v: Budget) => void;
  close: () => void;
  live: boolean;
}) {
  const [daily, rate] = useState(value.daily),
    [duration, days] = useState(value.duration);
  return (
    <Sheet
      title="Budget & duration"
      close={() => {
        if (daily !== value.daily || duration !== value.duration)
          Alert.alert(
            "Discard changes?",
            "Your previous settings will be kept.",
            [
              { text: "Keep editing" },
              { text: "Discard", style: "destructive", onPress: close },
            ],
          );
        else close();
      }}
      action={
        <Button
          label={"Save · GH₵" + daily * duration}
          press={() => save({ daily, duration })}
        />
      }
    >
      <ScrollView>
        <Text style={s.heading}>Daily budget</Text>
        <View style={s.rail}>
          {[5, 10, 25, 50].map((n) => (
            <Pressable
              key={n}
              onPress={() => rate(n)}
              style={[s.chip, n === daily && s.selected]}
            >
              <Text style={s.small}>GH₵{n}</Text>
            </Pressable>
          ))}
        </View>
        {daily === 5 && (
          <Text style={s.warning}>
            A small budget can limit reach. Start here to compare results before
            spending more.
          </Text>
        )}
        <Text style={s.heading}>Duration in days</Text>
        <View style={s.rail}>
          {(live ? [1] : [1, 3, 7, 14]).map((n) => (
            <Pressable
              key={n}
              onPress={() => days(n)}
              style={[s.chip, n === duration && s.selected]}
            >
              <Text style={s.label}>{n}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.meta}>
          {live
            ? "Delivery ends when the stream ends, even if time remains."
            : "Delivery begins only after approval and verified payment. Views and sales are not guaranteed."}
        </Text>
      </ScrollView>
    </Sheet>
  );
}
type Panel =
  | "Select"
  | "Audience"
  | "Budget"
  | "Review"
  | "Settings"
  | "History"
  | "Rules"
  | "Sent"
  | "Payment";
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
  const [id, pick] = useState(initial),
    [panel, show] = useState<Panel>(),
    [goal, choose] = useState<Goal>("Open"),
    [audience, target] = useState<Audience>({ segment: "Everyone", place: "" }),
    [budget, cost] = useState<Budget>({ daily: 5, duration: 3 }),
    [pending, wait] = useState(false),
    [agree, accept] = useState(false),
    [pay, payment] = useState<RecordRow>();
  const lock = useRef(false);
  useEffect(() => {
    let alive = true;
    fail(false);
    supabase.rpc("campaign", { op: "mine" }).then(({ data, error }) => {
      if (!alive) return;
      if (error) fail(true);
      else set(data);
    });
    return () => {
      alive = false;
    };
  }, [version]);
  const items = data?.items || [],
    item = items.find((i) => i.id === id),
    live = item?.kind === "Live",
    duration = live ? 1 : budget.duration,
    total = duration * budget.daily;
  const goals = [openGoal(item), "More messages", "More profile visits"],
    ids: Goal[] = ["Open", "Chat", "Profile"];
  const desc = audience.segment + " · " + (audience.place || "All areas");
  function exit() {
    show(undefined);
  }
  async function submit() {
    if (!item || lock.current || !agree) return;
    lock.current = true;
    wait(true);
    try {
      const { error } = await supabase.rpc("submit_promotion", {
        item: item.id,
        goal,
        segment: audience.segment,
        place: audience.place,
        daily: budget.daily,
        duration,
      });
      if (error) throw error;
      show("Sent");
      accept(false);
      reload((n) => n + 1);
    } catch (e: any) {
      Alert.alert(
        "Couldn’t submit promotion",
        e?.message || "Check your connection and try again.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function reset() {
    if (
      id === initial &&
      budget.daily === 5 &&
      budget.duration === 3 &&
      goal === "Open" &&
      !audience.place &&
      audience.segment === "Everyone"
    )
      return close();
    Alert.alert(
      "Discard changes?",
      "Your unsent promotion settings will be lost.",
      [
        { text: "Keep editing" },
        { text: "Discard", style: "destructive", onPress: close },
      ],
    );
  }
  function select(c: Creative) {
    pick(c.id);
    exit();
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#edf3ff" }}>
      <View style={[s.row, { paddingHorizontal: 16, height: 50 }]}>
        <Pressable accessibilityLabel="Back" hitSlop={12} onPress={reset}>
          <ArrowLeft size={23} />
        </Pressable>
        <Text
          style={[s.heading, s.fill, { textAlign: "center", marginTop: 0 }]}
        >
          Promote
        </Text>
        <Pressable
          accessibilityLabel="Campaigns"
          hitSlop={10}
          onPress={() => {
            reload((n) => n + 1);
            show("History");
          }}
        >
          <History size={22} />
        </Pressable>
      </View>
      <ScrollView
        style={{ backgroundColor: "#f3f5f9" }}
        contentContainerStyle={{ paddingBottom: 18, gap: 10 }}
      >
        <View
          style={[
            s.row,
            {
              backgroundColor: "#edf3ff",
              paddingHorizontal: 20,
              paddingBottom: 10,
            },
          ]}
        >
          <View style={s.fill}>
            <Text style={s.big}>Reach more people</Text>
            <Text style={s.meta}>Grow your audience on Brelap</Text>
          </View>
          <LottieView
            source={require("../design/lottie/posts.json")}
            autoPlay
            loop
            style={{ width: 99, height: 72 }}
          />
        </View>
        <View style={s.card}>
          <Text style={s.title}>Choose your goal</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {["Get views", "Get leads", "Build audience"].map((name, i) => (
              <Pressable
                key={name}
                style={[s.tab, goal === ids[i] && { borderBottomColor: blue }]}
                onPress={() => choose(ids[i])}
              >
                <Text style={[s.small, goal === ids[i] && s.link]}>{name}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {goals.map((g, i) => {
            const Icon = [Eye, MessageCircle, Users][i];
            return (
              <Option
                key={g}
                label={g}
                icon={<Icon color={goal === ids[i] ? blue : ink} size={19} />}
                on={goal === ids[i]}
                press={() => choose(ids[i])}
              />
            );
          })}
          <Text style={s.meta}>
            {goal === "Chat"
              ? "Opens a chat with you. Members choose whether to send a message."
              : goal === "Profile"
                ? "Opens your Brelap profile."
                : "Opens the selected content."}
          </Text>
        </View>
        <View style={s.card}>
          <Pressable style={s.head} onPress={() => show("Select")}>
            <Text style={s.title}>Select content</Text>
            <View style={s.row}>
              <Text style={s.link}>{item ? category(item) : "All types"}</Text>
              <ChevronRight color={blue} size={17} />
            </View>
          </Pressable>
          {error ? (
            <Pressable onPress={() => reload((n) => n + 1)}>
              <Text style={s.warning}>Unable to load content · Retry</Text>
            </Pressable>
          ) : !data ? (
            <View style={[s.thumb, { width: 86, height: 86 }]} />
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.rail}
              >
                {item && (
                  <Pressable onPress={() => show("Select")}>
                    <Thumb item={item} size={86} />
                    <View style={s.tick}>
                      <Check size={14} color="white" />
                    </View>
                  </Pressable>
                )}
                <Pressable
                  accessibilityLabel="Choose content type"
                  style={[s.thumb, { width: 86, height: 86 }]}
                  onPress={() => show("Select")}
                >
                  <Plus size={25} color="#425269" />
                </Pressable>
                {!item &&
                  items.slice(0, 5).map((x) => (
                    <Pressable key={x.id} onPress={() => select(x)}>
                      <Thumb item={x} size={86} />
                    </Pressable>
                  ))}
              </ScrollView>
              <Text numberOfLines={2} style={s.meta}>
                {item?.title ||
                  (id
                    ? "This item is unavailable. Select another."
                    : "Choose a post, video, listing, lesson or live event.")}
              </Text>
            </>
          )}
        </View>
        <View style={s.card}>
          <Text style={s.title}>Define your audience</Text>
          <Pressable style={s.option} onPress={() => show("Audience")}>
            <Target size={20} />
            <View style={s.fill}>
              <Text style={s.label}>{desc}</Text>
              <Text style={s.meta}>Interests and location</Text>
            </View>
            <ChevronRight size={19} />
          </Pressable>
          <Text style={s.title}>Budget & duration</Text>
          <Pressable style={s.option} onPress={() => show("Budget")}>
            <Wallet size={20} />
            <View style={s.fill}>
              <Text style={s.label}>
                GH₵{budget.daily} daily · {duration}{" "}
                {duration === 1 ? "day" : "days"}
              </Text>
              <Text style={s.meta}>Total budget GH₵{total}</Text>
            </View>
            <ChevronRight size={19} />
          </Pressable>
          {item?.kind === "Announcement" && (
            <Text style={s.warning}>
              This announcement stops when the event starts. Use Live settings
              to promote the broadcast itself.
            </Text>
          )}
          {live && (
            <Text style={s.warning}>
              This promotion stops when the broadcast ends.
            </Text>
          )}
        </View>
        <View style={s.card}>
          <Pressable style={s.option} onPress={() => show("Rules")}>
            <ShieldCheck size={20} />
            <Text style={[s.label, s.fill]}>Advertising guidelines</Text>
            <ChevronRight size={18} />
          </Pressable>
          <Pressable style={s.option} onPress={() => show("Settings")}>
            <Settings2 size={20} />
            <Text style={[s.label, s.fill]}>Ad privacy settings</Text>
            <ChevronRight size={18} />
          </Pressable>
        </View>
      </ScrollView>
      <View style={s.footer}>
        <View style={s.fill}>
          <Text style={s.meta}>Total</Text>
          <Text style={s.big}>GH₵{total}</Text>
        </View>
        <Button
          label={item ? "Review" : "Select content"}
          disabled={!data}
          press={() => {
            accept(false);
            show(item ? "Review" : "Select");
          }}
        />
      </View>
      {panel === "Select" && (
        <Choose items={items} selected={item} select={select} close={exit} />
      )}
      {panel === "Audience" && (
        <AudienceSheet
          value={audience}
          save={(v) => {
            target(v);
            exit();
          }}
          close={exit}
        />
      )}
      {panel === "Budget" && (
        <BudgetSheet
          live={live}
          value={{ ...budget, duration }}
          save={(v) => {
            cost(v);
            exit();
          }}
          close={exit}
        />
      )}
      {panel === "Review" && item && (
        <Sheet
          title="Confirm promotion"
          close={() => {
            if (!pending) exit();
          }}
          action={
            <Button
              label={
                pending ? "Submitting…" : "Submit for review · GH₵" + total
              }
              disabled={!agree || pending}
              press={submit}
            />
          }
        >
          <ScrollView>
            <View style={s.option}>
              <Thumb item={item} />
              <View style={s.fill}>
                <Text style={s.link}>Sponsored · Preview</Text>
                <Text numberOfLines={3} style={s.label}>
                  {item.title}
                </Text>
              </View>
            </View>
            {[
              ["Goal", goals[ids.indexOf(goal)]],
              ["Audience", desc],
              ["Budget", "GH₵" + budget.daily + " × " + duration + " days"],
              ["Total", "GH₵" + total],
            ].map(([l, v]) => (
              <View style={s.head} key={l}>
                <Text style={s.meta}>{l}</Text>
                <Text style={[s.label, { flexShrink: 1, textAlign: "right" }]}>
                  {v}
                </Text>
              </View>
            ))}
            <Text style={s.meta}>
              Brelap reviews your content and destination before payment. No
              charge today. Changing the content requires another review.
            </Text>
            <Option
              label="I have rights to this content. My offer is lawful and accurate."
              on={agree}
              press={() => accept(!agree)}
            />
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
                  {h.objective} · {h.audience} · {h.area || "All areas"}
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
    fontSize: 18,
    color: ink,
    marginTop: 12,
  },
  title: { fontFamily: "JakartaBold", fontSize: 16, color: ink },
  big: { fontFamily: "JakartaBold", fontSize: 21, color: ink },
  label: { fontFamily: "JakartaSemi", fontSize: 14, color: ink },
  meta: {
    fontFamily: "Jakarta",
    fontSize: 13,
    lineHeight: 20,
    color: "#637089",
  },
  small: { fontFamily: "JakartaSemi", fontSize: 13, color: "#45516a" },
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
    marginHorizontal: 12,
    padding: 16,
    gap: 6,
    borderRadius: 18,
  },
  tab: {
    paddingVertical: 12,
    marginRight: 20,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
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
    paddingVertical: 14,
    gap: 12,
    borderBottomColor: "#f0f2f7",
    borderBottomWidth: 1,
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
    marginTop: 12,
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
    borderRadius: 18,
    gap: 9,
    marginVertical: 9,
  },
});
