import { CardBackdrop } from "./CardBackdrop";
import { useEffect, useState } from "react";
import { Pressable, ScrollView } from "./TouchFeedback";
import {
  ActivityIndicator,
  Modal,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useRouter } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
import { colors } from "../constants/theme";
import { FilledIcon as Icon } from "./FilledIcon";
import { Composer } from "./Composer";
import { Option, titles } from "./PostOptions";
import { MediaPreview } from "./MediaPreview";
import { timeline, percent } from "./insightMath";
type Report = {
  access: "owner";
  body: string;
  visibility: string;
  media?: string;
  created: string;
  views: number;
  followers: number;
  history: [string, number][];
  traffic: Record<string, number>;
  likes: number;
  comments: number;
  reposts: number;
  saves: number;
};
type Result = Report | { access: "join" | "create" | "error" | "login" };
const navy = "#123D6C";
const sources: Record<string, string> = {
  feed: "Feed",
  profile: "Your profile",
  reels: "Reels",
  unknown: "Source unavailable",
};
export function Insights({
  id,
  close,
  exitViewer,
}: {
  id: string;
  close: () => void;
  exitViewer?: () => void;
}) {
  const router = useRouter(),
    { session } = useAuth(),
    [result, set] = useState<Result>(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    if (!session) {
      set({ access: "login" });
      return;
    }
    supabase.rpc("fixora_insights", { target: id }).then(({ data, error }) => {
      if (live) set(error || !data ? { access: "error" } : data);
    });
    return () => {
      live = false;
    };
  }, [id, session?.user.id, attempt]);
  if (!result)
    return (
      <View
        pointerEvents="none"
        style={{ position: "absolute", bottom: 60, alignSelf: "center" }}
      >
        <ActivityIndicator color={colors.blue} />
      </View>
    );
  if (result.access === "owner")
    return <Details id={id} r={result} close={close} />;
  const [title, description, button] = {
    join: [
      "Post insights",
      "Only the author can see these metrics. Repairers and vendors can use insights to track their work on Fixora.",
      "Join as a repairer or vendor",
    ],
    create: [
      "Only the author can see these insights",
      "Create a post on your profile to track your own views, likes and engagement.",
      "Create a post",
    ],
    login: [
      "Sign in to Fixora",
      "Sign in to check your post insights.",
      "Sign in",
    ],
    error: [
      "Couldn’t load insights",
      "Check your connection and try again.",
      "Try again",
    ],
  }[result.access];
  function next() {
    if (result?.access === "error") {
      set(undefined);
      retry((n) => n + 1);
      return;
    }
    close();
    exitViewer?.();
    const route =
      result?.access === "create"
        ? "/profile/me?compose=1"
        : result?.access === "login"
          ? "/sign-in"
          : "/profile/join";
    requestAnimationFrame(() => router.push(route as never));
  }
  return (
    <Composer fit close={close}>
      <View style={{ paddingTop: 6, paddingBottom: 5 }}>
        <Icon name="bar-chart" size={29} color={colors.blue} />
        <Text style={[s.h, { marginTop: 12 }]}>{title}</Text>
        <Text style={[s.copy, { marginVertical: 12 }]}>{description}</Text>
        <Pressable accessibilityRole="button" onPress={next} style={s.cta}>
          <Text style={[s.bold, { color: "white", textAlign: "center" }]}>
            {button}
          </Text>
        </Pressable>
      </View>
    </Composer>
  );
}
function Chart({ r }: { r: Report }) {
  const max = Math.max(2, Math.ceil(r.views / 2) * 2),
    today = Date.now();
  const line = timeline(r.history, r.created, today)
    .map(
      ({ x, value }, i) =>
        (i ? "L" : "M") + x * 300 + " " + (120 - (value / max) * 120),
    )
    .join(" ");
  return (
    <View
      accessible
      accessibilityLabel={r.views + " unique viewers since publication"}
    >
      <View style={[s.row, { height: 140, marginVertical: 14 }]}>
        <View
          style={{
            height: 140,
            justifyContent: "space-between",
            marginRight: 12,
          }}
        >
          {[max, max / 2, 0].map((n) => (
            <Text key={n} style={s.small}>
              {n}
            </Text>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Svg
            width="100%"
            height={126}
            viewBox="0 -3 300 126"
            preserveAspectRatio="none"
          >
            <Path d="M0 0H300 M0 60H300 M0 120H300" stroke={colors.line} />
            <Path
              d={line + " L300 120H0Z"}
              fill={colors.blue}
              fillOpacity={0.1}
            />
            <Path d={line} stroke={colors.blue} strokeWidth={3} fill="none" />
          </Svg>
        </View>
      </View>
      <View style={s.row}>
        <Text style={s.small}>{new Date(r.created).toLocaleDateString()}</Text>
        <Text style={s.small}>Today</Text>
      </View>
    </View>
  );
}
function Cards({ children }: { children: React.ReactNode[] }) {
  const { width } = useWindowDimensions(),
    w = Math.max(220, width - 66),
    [page, select] = useState(0);
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={w + 12}
        decelerationRate="fast"
        onScroll={(e) =>
          select(
            Math.max(
              0,
              Math.min(
                children.length - 1,
                Math.round(e.nativeEvent.contentOffset.x / (w + 12)),
              ),
            ),
          )
        }
        scrollEventThrottle={32}
      >
        {children.map((c, i) => (
          <View style={[s.card, { width: w, marginRight: 12 }]} key={i}><CardBackdrop radius={17} pattern="glass" strength={0.29} />
            {c}
          </View>
        ))}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          gap: 6,
          alignSelf: "center",
          marginTop: 12,
        }}
      >
        {children.map((_, i) => (
          <View
            key={i}
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: i === page ? colors.ink : colors.line,
            }}
          />
        ))}
      </View>
    </>
  );
}
function Details({
  id,
  r,
  close,
}: {
  id: string;
  r: Report;
  close: () => void;
}) {
  const [menu, show] = useState(false);
  const total = r.likes + r.comments + r.reposts + r.saves,
    pct = percent(r.followers, r.views);
  const date = new Date(r.created).toLocaleString();
  const actions = [
    ["heart", "Reactions", r.likes],
    ["chatbubble", "Comments", r.comments],
    ["repeat", "Reposts", r.reposts],
    ["bookmark", "Saves", r.saves],
  ] as const;
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
            <View
              style={[
                s.row,
                {
                  paddingHorizontal: 18,
                  height: 56,
                  borderBottomWidth: 1,
                  borderColor: colors.line,
                },
              ]}
            >
              <Pressable accessibilityLabel="Back" onPress={close} hitSlop={12}>
                <Icon name="chevron-back" size={24} color={colors.ink} />
              </Pressable>
              <Text style={s.bold}>Post details</Text>
              <Pressable
                accessibilityLabel="Post actions"
                hitSlop={12}
                onPress={() => show(true)}
              >
                <Icon name="ellipsis-horizontal" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            >
              <Pressable
                onPress={close}
                accessibilityLabel="See original post"
                style={[
                  s.card,
                  { width: "78%", alignSelf: "center", elevation: 2 },
                ]}
              ><CardBackdrop radius={17} pattern="silk" strength={0.29} />
                {r.media && (
                  <MediaPreview
                    uri={r.media}
                    muted
                    paused
                    style={{ height: 128, width: "100%", borderRadius: 10 }}
                  />
                )}
                {!!r.body && (
                  <Text numberOfLines={3} style={s.copy}>
                    {r.body}
                  </Text>
                )}
              </Pressable>
              <Text
                style={[s.small, { textAlign: "center", marginVertical: 15 }]}
              >
                {titles[r.visibility]} · {date}
              </Text>
              <View style={[s.row, { gap: 10 }]}>
                {[
                  ["Views", r.views],
                  ["Engagement", total],
                ].map(([name, num]) => (
                  <View key={name} style={[s.card, { flex: 1 }]}><CardBackdrop radius={17} pattern="orbit" strength={0.29} />
                    <Text style={s.small}>{name}</Text>
                    <Text style={[s.h, { marginTop: 6 }]}>{num}</Text>
                  </View>
                ))}
              </View>
              <Text style={s.h}>Views over time</Text>
              <Text style={s.small}>
                Each signed-in viewer counts once per post.
              </Text>
              <Chart r={r} />
              <Text style={s.h}>Where your views came from</Text>
              <View style={s.card}><CardBackdrop radius={17} pattern="ribbon" strength={0.18} />
                {!r.views ? (
                  <Text style={s.copy}>No recorded views yet.</Text>
                ) : (
                  Object.entries(r.traffic).map(([key, n]) => (
                    <View key={key} style={{ paddingVertical: 6 }}>
                      <View style={s.row}>
                        <Text style={s.copy}>{sources[key] || key}</Text>
                        <Text style={s.bold}>{percent(n, r.views)}%</Text>
                      </View>
                      <View
                        style={{
                          marginTop: 6,
                          height: 7,
                          backgroundColor: colors.soft,
                          borderRadius: 5,
                        }}
                      >
                        <View
                          style={{
                            height: 7,
                            width: `${(100 * n) / r.views}%`,
                            backgroundColor: colors.blue,
                            borderRadius: 5,
                          }}
                        />
                      </View>
                    </View>
                  ))
                )}
              </View>
              <Text style={s.h}>{total} Engagement</Text>
              {actions.map(([icon, label, n]) => (
                <View key={label} style={[s.row, { minHeight: 48, gap: 13 }]}>
                  <Icon
                    name={icon}
                    size={22}
                    color={icon === "heart" ? colors.accent : colors.ink}
                  />
                  <Text style={[s.copy, { flex: 1 }]}>{label}</Text>
                  <Text style={s.bold}>{n}</Text>
                </View>
              ))}
              <Text style={s.h}>Reactions</Text>
              <View style={[s.card, s.row, { gap: 10 }]}><CardBackdrop radius={17} pattern="glass" strength={0.29} />
                <Icon name="heart" color={colors.accent} size={26} />
                <Text style={[s.bold, { flex: 1 }]}>Likes</Text>
                <Text style={s.bold}>{r.likes}</Text>
              </View>
              <Text style={s.h}>Followers vs. non-followers</Text>
              <View style={{ alignSelf: "center" }}>
                <Svg width={165} height={165}>
                  <Circle
                    cx={82}
                    cy={82}
                    r={66}
                    fill="none"
                    stroke={r.views ? navy : colors.line}
                    strokeWidth={17}
                  />
                  {r.followers > 0 && (
                    <Circle
                      cx={82}
                      cy={82}
                      r={66}
                      fill="none"
                      stroke={colors.blue}
                      strokeWidth={17}
                      strokeDasharray={[(414.69 * r.followers) / r.views, 415]}
                      rotation={-90}
                      origin="82,82"
                    />
                  )}
                </Svg>
              </View>
              <View style={[s.row, { justifyContent: "center", gap: 24 }]}>
                {[
                  [r.views ? 100 - pct : 0, "Non-followers", navy],
                  [pct, "Followers", colors.blue],
                ].map(([n, label, color]) => (
                  <View key={label} style={{ alignItems: "center" }}>
                    <Text style={s.bold}>{n}%</Text>
                    <Text style={s.small}>
                      <Text style={{ color: String(color) }}>● </Text>
                      {label}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={s.h}>Demographics</Text>
              <Cards>
                {["Age and gender", "Countries"].map((label) => (
                  <View key={label}>
                    <Text style={s.bold}>{label}</Text>
                    <Text style={s.small}>
                      Fixora doesn’t collect this information for post views.
                    </Text>
                  </View>
                ))}
              </Cards>
              <Text style={s.h}>Tips for better performance</Text>
              <Cards>
                {[
                  [
                    "location",
                    "Add a location",
                    "Mention your service area so customers know where to find you.",
                  ],
                  [
                    "camera",
                    "Show the result",
                    "Pair a before photo with the completed repair.",
                  ],
                  [
                    "chatbubble",
                    "Start a conversation",
                    "Ask what readers want to know about the repair.",
                  ],
                ].map(([icon, title, copy]) => (
                  <View key={title}>
                    <Icon name={icon as any} size={23} color={colors.blue} />
                    <Text style={[s.bold, { marginVertical: 8 }]}>{title}</Text>
                    <Text style={s.copy}>{copy}</Text>
                  </View>
                ))}
              </Cards>
            </ScrollView>
            {menu && (
              <Composer fit close={() => show(false)}>
                <Option
                  icon="share"
                  label="Share post"
                  detail="Choose a group or contact"
                  press={() => {
                    show(false);
                    void Share.share({
                      message: "fixora-standalone://community?post=" + id,
                    });
                  }}
                />
                <Option
                  icon="albums"
                  label="See original post"
                  press={() => {
                    show(false);
                    close();
                  }}
                />
              </Composer>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}
const s = StyleSheet.create({
  h: {
    fontFamily: "JakartaBold",
    fontSize: 21,
    color: colors.ink,
    marginTop: 24,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  card: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "white",
    borderRadius: 17,
    padding: 15,
  },
  copy: {
    fontSize: 16,
    fontFamily: "JakartaSemi",
    lineHeight: 23,
    color: colors.ink,
  },
  bold: { fontFamily: "JakartaBold", fontSize: 17, color: colors.ink },
  small: {
    fontFamily: "JakartaSemi",
    fontSize: 14,
    color: "#545962",
    lineHeight: 21,
  },
  cta: {
    paddingVertical: 15,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.blue,
    marginTop: 6,
  },
});
