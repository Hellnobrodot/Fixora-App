import { Monetization } from "./Monetization";
import { MediaPager } from "./MediaPager";
import { StudioHome, PostRow, PhotoGrid, Banner, Thumb } from "./StudioMedia";
import { StudioArt } from "./StudioArt";
import { Image } from "./DeviceImage";
import Svg, {
  Path,
  Defs,
  LinearGradient,
  Stop,
  Polyline,
} from "react-native-svg";
import { Promote } from "./Promote";
import { useCallback, useState } from "react";
import {
  Text,
  View,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Share,
  Linking,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Settings,
  ChevronRight,
  BarChart3,
  BookOpen,
  Wallet,
  ShieldCheck,
  History,
  BriefcaseBusiness,
  Video,
  FileText,
  Users,
  TrendingUp,
  Clock,
  Heart,
  MessageCircle,
  Eye,
  ArrowLeft,
  Radio,
  ShoppingBag,
  Star,
  Plus,
  CircleUserRound,
  Search,
  Bookmark,
  Lock,
} from "./StudioIcons";
import Motion, { FadeInDown } from "react-native-reanimated";
import { Pressable } from "./TouchFeedback";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { Scene } from "./Scene";
import { LiveRooms } from "./LiveRooms";
import { colors } from "../constants/theme";
import { SafeAreaView } from "react-native-safe-area-context";
const studioCache = new Map<string, any>();
const periods = [7, 28, 60, 365];
const blue = colors.blue;
export function Studio({
  onScroll,
  initialDays = 7,
  page = "Studio",
}: {
  onScroll?: any;
  initialDays?: number;
  page?: string;
}) {
  const uid = useAuth().session?.user.id,
    router = useRouter();
  const [days, choose] = useState(initialDays),
    [result, save] = useState<any>(() =>
      uid && page === "Studio" ? studioCache.get(uid) : null,
    ),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [refresh, update] = useState(0);
  const go = (path: string) => router.push(path as never);
  const [playing, play] = useState("");
  const home = page === "Studio";
  const control = (title: string) =>
    "/profile/controls?page=" + encodeURIComponent(title);
  const open = (p: string) =>
    p === page
      ? undefined
      : p.startsWith("/")
        ? go(p)
        : go("/studio?page=" + encodeURIComponent(p) + "&days=" + days);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (!uid) {
        save(undefined);
        return;
      }
      wait(true);
      fail("");
      async function load() {
        const { data, error } = await supabase.rpc("fixora_studio", { days });
        if (error) throw error;
        let items: any[] = [];
        const feedIds = [...(data?.trending || []), ...(data?.top || [])].map(
          (x) => x.id,
        );
        const [
          { data: media },
          { data: viewer },
          { data: boundaries, error: blockedError },
        ] = await Promise.all([
          feedIds.length
            ? supabase
                .from("posts_feed")
                .select("id,author_id,username,avatar_url,media_urls,body")
                .in("id", feedIds)
            : Promise.resolve({ data: [] }),
          supabase
            .from("profiles")
            .select("avatar_url,username")
            .eq("id", uid)
            .maybeSingle(),
          supabase.rpc("fixora_boundaries"),
        ]);
        if (blockedError) throw blockedError;
        const hidden = new Set(boundaries.map((x: any) => x.blocked_id));
        const combine = (rows: any[]) =>
          rows?.flatMap((x: any) => {
            const m = media?.find((y) => y.id === x.id);
            return m && !hidden.has(m.author_id) ? [{ ...x, ...m }] : [];
          }) || [];

        const history = page === "Watch history",
          comments = page === "Comment history",
          likes = page === "Liked posts";
        if (history || comments || likes) {
          const date = history ? "viewed_at" : "created_at";
          const r = history
            ? await supabase.rpc("watched_videos")
            : await supabase
                .from(comments ? "comments" : "post_likes")
                .select("*")
                .eq(
                  history ? "viewer_id" : comments ? "author_id" : "user_id",
                  uid,
                )
                .order(date, { ascending: false })
                .limit(100);
          if (r.error) throw r.error;
          const ids = (r.data || []).map((x: any) => x.post_id);
          if (ids.length) {
            const posts = await supabase
              .from("posts_feed")
              .select("*")
              .in("id", ids);
            if (posts.error) throw posts.error;
            items = (r.data || []).flatMap((x) => {
              const post = posts.data.find((y) => y.id === x.post_id);
              return post && !hidden.has(post.author_id)
                ? [
                    {
                      ...post,
                      media_urls: history ? x.clips : post.media_urls,
                      title: x.body || post.body || "Media post",
                      id: x.post_id,
                      date: new Date(x[date]).toLocaleString(),
                    },
                  ]
                : [];
            });
          }
        }
        if (live) {
          const next = {
            ...data,
            viewer,
            top: combine(data?.top),
            trending: combine(data?.trending),
            items,
            uid,
            days,
          };
          if (home && uid) {
            studioCache.clear();
            studioCache.set(uid, next);
          }
          save(next);
        }
      }
      load()
        .catch(() => {
          if (live) fail("Couldn’t refresh Studio. Tap to retry.");
        })
        .finally(() => {
          if (live) wait(false);
        });
      return () => {
        live = false;
      };
    }, [uid, days, refresh, page]),
  );
  const d = result?.uid === uid && result?.days === days ? result : null;
  const pro = d?.verified && ["vendor", "repairer"].includes(d.role);
  const row = (Icon: any, name: string, to: string, meta?: string) => (
    <Pressable key={name} onPress={() => open(to)} style={s.row}>
      <Icon size={20} color={colors.ink} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={s.label}>
          {name}
        </Text>
        {!!meta && <Text style={s.meta}>{meta}</Text>}
      </View>
      <ChevronRight size={17} color="#9aa5b5" />
    </Pressable>
  );
  const panel = (title: string, body: any) => (
    <Motion.View entering={FadeInDown.duration(220)} style={s.card}>
      <Text style={s.h}>{title}</Text>
      {body}
    </Motion.View>
  );
  const tabs = (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {periods.map((t) => (
        <Pressable
          key={t}
          style={{
            flex: 1,
            alignItems: "center",
            paddingVertical: 10,
            borderRadius: 20,
            backgroundColor: days === t ? "#15161c" : "white",
          }}
          onPress={() => choose(t)}
        >
          <Text
            style={{
              fontFamily: "JakartaSemi",
              fontSize: 14,
              color: days === t ? "white" : colors.ink,
            }}
          >
            {t} days
          </Text>
        </Pressable>
      ))}
    </View>
  );
  const bars = (values: any) => {
    const entries = Object.entries<number>(values || {});
    const total = entries.reduce((a, b) => a + b[1], 0);
    return !total ? (
      <Text style={s.meta}>No views in this period</Text>
    ) : (
      entries.map(([k, n]) => (
        <View key={k} style={{ gap: 7, paddingVertical: 8 }}>
          <Text style={s.label}>
            {k} · {n}
          </Text>
          <View
            style={{ height: 7, borderRadius: 6, backgroundColor: "#edf3ff" }}
          >
            <View
              style={{
                width: ((100 * n) / total + "%") as any,
                borderRadius: 6,
                height: 7,
                backgroundColor: blue,
              }}
            />
          </View>
        </View>
      ))
    );
  };
  const summary = (
    <View style={s.card}>
      <Pressable
        disabled={!home}
        onPress={() => open("Analytics")}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={s.h}>{home ? "Analytics" : "Key metrics"}</Text>
        {home ? (
          <ChevronRight size={17} color="#888" />
        ) : (
          <Text style={s.meta}>Last {days} days</Text>
        )}
      </Pressable>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          rowGap: 8,
          marginTop: 6,
        }}
      >
        {(home
          ? [
              ["Post views", d?.views, "Top posts"],
              ["New followers", d?.newFollowers, "Audience"],
              ["Likes", d?.likes, "Analytics"],
            ]
          : [
              ["Post views", d?.views, "Top posts"],
              ["Viewers", d?.people, "Audience"],
              ["Likes", d?.likes, "Top posts"],
              ["Comments", d?.comments, "Top posts"],
              ["New followers", d?.newFollowers, "Audience"],
              ["Followers", d?.followers, "Audience"],
            ]
        ).map(([label, value, to], i) => (
          <Pressable
            key={label}
            onPress={() => open(to)}
            style={
              home
                ? { width: "32%", gap: 4 }
                : {
                    width: "48.6%",
                    padding: 12,
                    gap: 6,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: i ? "#ebedf2" : "#8ab9fa",
                    backgroundColor: i ? "white" : "#f1f7ff",
                  }
            }
          >
            <Text style={s.meta} numberOfLines={1} adjustsFontSizeToFit>
              {label}
            </Text>
            <Text style={s.number}>{Number(value || 0).toLocaleString()}</Text>
          </Pressable>
        ))}
      </View>
      {home && (
        <Text style={[s.meta, { color: blue, marginTop: 5 }]}>Last 7 days</Text>
      )}
    </View>
  );
  const analytics = (
    <>
      {tabs}
      {summary}
      {panel("View history", <Trend days={days} counts={d?.daily || {}} />)}
      {panel(
        "Content",
        <>
          {row(TrendingUp, "Top posts", "Top posts")}
          {row(Eye, "Traffic sources", "Traffic sources")}
          {row(Users, "Audience", "Audience")}
          {row(Radio, "Live center", "Live center")}
        </>,
      )}
    </>
  );
  const content: Record<string, any> = {
    Studio: <StudioHome d={d} pro={pro} open={open} summary={summary} />,
    Inspiration: (
      <>
        {tabs}
        {panel(
          "Trending posts",
          d?.trending?.length ? (
            d.trending.map((x: any, i: number) => (
              <PostRow key={x.id} x={x} i={i} open={open} />
            ))
          ) : (
            <Scene name="posts" />
          ),
        )}
      </>
    ),
    Promote: <Promote />,
    Analytics: analytics,
    "Top posts": (
      <>
        {tabs}
        {panel(
          "Ranked by views",
          d?.top?.length ? (
            d.top.map((x: any, i: number) => (
              <PostRow key={x.id} x={x} i={i} open={open} />
            ))
          ) : (
            <Scene name="posts" />
          ),
        )}
      </>
    ),
    "Traffic sources": (
      <>
        {tabs}
        {panel("Where views came from", bars(d?.sources))}
      </>
    ),
    Audience: (
      <>
        {tabs}
        {panel(
          "Audience",
          <>
            <Text style={s.number}>{d?.people}</Text>
            <Text style={s.meta}>Unique signed-in viewers</Text>
            <Text style={s.number}>{d?.followers}</Text>
            <Text style={s.meta}>Total followers today</Text>
          </>,
        )}
        {panel(
          "Active hours · UTC",
          bars(
            Object.fromEntries(
              Object.entries(d?.hours || {}).map(([k, v]) => [
                k.padStart(2, "0") + ":00",
                v,
              ]),
            ),
          ),
        )}
      </>
    ),
    "Live center": (
      <>
        {tabs}
        <View
          style={[
            s.card,
            { alignItems: "center", gap: 12, paddingVertical: 24 },
          ]}
        >
          <StudioArt name="classes" size={200} />
          <Text style={s.number}>Live analytics</Text>
          <Text style={s.meta}>Review past broadcasts and peak viewers.</Text>
          <LiveRooms composer />
        </View>
        {panel(
          "Past broadcasts",
          d?.live?.length ? (
            d.live.map((x: any) => (
              <View style={s.row} key={x.started}>
                <Text style={{ flex: 1, fontFamily: "JakartaSemi" }}>
                  {x.title}
                  {"\n"}
                  {new Date(x.started).toLocaleDateString()}
                </Text>
                <Text style={{ fontFamily: "JakartaSemi" }}>Peak {x.peak}</Text>
              </View>
            ))
          ) : (
            <Text style={s.meta}>No broadcasts in this period</Text>
          ),
        )}
      </>
    ),
    "Business suite": panel(
      "Business suite",
      <>
        <Pressable onPress={() => open("/profile/me")} style={s.row}>
          {d?.viewer?.avatar_url ? (
            <Image
              source={{ uri: d.viewer.avatar_url }}
              style={{ width: 52, height: 52, borderRadius: 26 }}
            />
          ) : (
            <CircleUserRound size={44} color={blue} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={s.h}>{d?.name}</Text>
            <Text style={s.meta}>
              {pro ? "Verified " + d.role : "Personal account"}
            </Text>
          </View>
          <ChevronRight size={16} />
        </Pressable>
        <Banner
          title="Reach more people"
          copy="Promote your work on Fixora"
          image={3}
          press={() => open("Promote")}
        />
        {row(CircleUserRound, "Edit profile", "/profile/edit")}
        {row(BarChart3, "Analytics", "Analytics")}
        {pro ? (
          <>
            {row(BriefcaseBusiness, "Manage services", "/services-manage")}
            {d?.role === "vendor" ? (
              <>
                {row(ShoppingBag, "My shop", "/vendor-shop")}
                {row(FileText, "Sales", "/vendor-orders")}
              </>
            ) : (
              row(BriefcaseBusiness, "Repair dashboard", "/repairer/dashboard")
            )}
          </>
        ) : (
          row(ShieldCheck, "Business verification", "/profile/join")
        )}
        {row(Wallet, "Monetization", "Monetization")}
      </>,
    ),
    Monetization: <Monetization />,
    "Activity center": panel(
      "Your activity",
      <>
        {row(History, "Watch history", "Watch history", "Videos only")}
        {row(
          Heart,
          "Watched items",
          "/watched",
          "Products, auctions and services",
        )}
        {row(MessageCircle, "Comment history", "Comment history")}
        {row(Heart, "Liked posts", "Liked posts")}
        {row(Bookmark, "Saved", "/profile/saved")}
        {row(FileText, "Orders", "/profile/orders")}
      </>,
    ),
    "Security and permissions": panel(
      "Account protection",
      <>
        {row(ShieldCheck, "Security center", control("Security center"))}
        {row(
          Lock,
          "Two-step verification",
          control("Two-factor authentication"),
        )}
        {row(
          Clock,
          "Signed-in devices",
          control("Login devices / active sessions"),
        )}
        {row(
          ShieldCheck,
          "Security checkup",
          "/profile/preferences?page=Security%20checkup",
        )}
        {row(
          History,
          "Sign-in history",
          "/profile/preferences?page=Sign-in%20history",
        )}
        {row(Users, "Blocked accounts", control("Blocked users"))}
        <Pressable style={s.row} onPress={() => Linking.openSettings()}>
          <Settings color={blue} />
          <Text style={s.label}>Device permissions</Text>
        </Pressable>
        {row(
          FileText,
          "Data and account controls",
          control("Data & account controls"),
        )}
      </>,
    ),
  };
  const body = (
    <ScrollView
      onScroll={onScroll}
      refreshControl={
        <RefreshControl
          refreshing={busy && refresh > 0}
          onRefresh={() => update((x) => x + 1)}
        />
      }
      contentContainerStyle={s.body}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          backgroundColor: "white",
          paddingHorizontal: 16,
          paddingVertical: 14,
          marginHorizontal: -12,
          marginTop: -12,
        }}
      >
        {home ? (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : go("/"))}
          >
            <ArrowLeft />
          </Pressable>
        ) : (
          <Pressable hitSlop={12} onPress={() => router.back()}>
            <ArrowLeft color={colors.ink} />
          </Pressable>
        )}
        <Text
          style={{
            flex: 1,
            fontFamily: "JakartaBold",
            fontSize: 17,
            textAlign: "center",
          }}
        >
          {home ? "Fixora Studio" : page}
        </Text>
        <Pressable
          accessibilityLabel="Settings"
          onPress={() => go("/profile/settings")}
        >
          <Settings color={colors.ink} />
        </Pressable>
      </View>
      {[
        "Analytics",
        "Top posts",
        "Audience",
        "Traffic sources",
        "Live center",
        "Inspiration",
      ].includes(page) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{
            marginHorizontal: -12,
            marginTop: -10,
            backgroundColor: "white",
          }}
          contentContainerStyle={{ gap: 18, paddingHorizontal: 16 }}
        >
          {[
            ["Overview", "Analytics"],
            ["Content", "Top posts"],
            ["Viewers", "Audience"],
            ["Traffic", "Traffic sources"],
            ["LIVE", "Live center"],
            ["Inspiration", "Inspiration"],
          ].map(([label, to]) => (
            <Pressable
              key={label}
              style={{
                paddingVertical: 11,
                borderBottomWidth: page === to ? 2 : 0,
                borderColor: blue,
              }}
              onPress={() =>
                router.replace(
                  ("/studio?page=" +
                    encodeURIComponent(to) +
                    "&days=" +
                    days) as never,
                )
              }
            >
              <Text
                style={[s.label, { color: page === to ? blue : "#656976" }]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!!error && (
        <Pressable onPress={() => update((x) => x + 1)}>
          <Text style={{ fontFamily: "JakartaSemi" }}>{error}</Text>
        </Pressable>
      )}
      {page === "Monetization" && uid ? (
        <Monetization />
      ) : !uid ? (
        row(Lock, "Sign in", "/sign-in")
      ) : !d ? (
        home ? (
          <StudioHome
            d={null}
            pro={false}
            open={open}
            summary={
              <View style={s.card}>
                <Text style={s.h}>Analytics</Text>
                <View
                  style={{
                    height: 48,
                    backgroundColor: "#f5f6fa",
                    borderRadius: 8,
                  }}
                />
              </View>
            }
          />
        ) : (
          <View style={{ alignItems: "center", paddingTop: 42 }}>
            <Scene name="posts" />
          </View>
        )
      ) : (
        content[page] ||
        panel(
          "Recent activity",
          d.items.length ? (
            page === "Watch history" || page === "Liked posts" ? (
              <>
                <PhotoGrid
                  items={d.items}
                  open={
                    page === "Watch history"
                      ? (path) => play(path.split("post=")[1])
                      : open
                  }
                />
                {playing && (
                  <MediaPager
                    start={{ postId: playing, mediaIndex: 0, isVideo: true }}
                    close={() => play("")}
                    posts={d.items.map((x: any) => ({
                      id: x.id,
                      authorId: x.author_id,
                      name: x.full_name || x.username,
                      handle: "@" + x.username,
                      authorImage: x.avatar_url,
                      verified: x.is_verified,
                      images: x.media_urls,
                      image: x.media_urls[0],
                      text: x.body || "",
                      views: x.view_count,
                      likes: x.like_count,
                      comments: x.comment_count,
                      reposts: x.repost_count,
                      liked: x.liked_by_me,
                      createdAt: x.created_at,
                    }))}
                  />
                )}
              </>
            ) : (
              d.items.map((x: any, i: number) => (
                <PostRow key={x.id + i} x={x} i={i} sub={x.date} open={open} />
              ))
            )
          ) : (
            <Scene name="posts" />
          ),
        )
      )}
    </ScrollView>
  );
  return home ? (
    body
  ) : (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f5f5f6" }}>
      {body}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  body: {
    backgroundColor: "#f5f5f6",
    flexGrow: 1,
    gap: 10,
    padding: 12,
    paddingBottom: 126,
  },
  card: { borderRadius: 14, padding: 15, backgroundColor: "white", gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingVertical: 9,
  },
  number: { fontFamily: "JakartaBold", fontSize: 22, color: colors.ink },
  h: { fontFamily: "JakartaBold", fontSize: 16, color: colors.ink },
  label: { fontFamily: "JakartaSemi", fontSize: 15, color: colors.ink },
  meta: {
    fontFamily: "JakartaSemi",
    fontSize: 14,
    color: "#454c59",
    lineHeight: 20,
  },
});
function Trend({
  days,
  counts,
}: {
  days: number;
  counts: Record<string, number>;
}) {
  const [index, set] = useState(-1);
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
  );
  const size = Math.ceil(days / 28);
  const bins = Array.from({ length: Math.ceil(days / size) }, (_, i) =>
    dates.slice(i * size, (i + 1) * size),
  );
  const values = bins.map((group) =>
    group.reduce((n, date) => n + (counts[date] || 0), 0),
  );
  const max = Math.max(1, ...values);
  const active = index < 0 || index >= bins.length ? bins.length - 1 : index;
  const fmt = (date: string) =>
    new Date(date).toLocaleDateString("en-GB", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <View style={{ gap: 12 }}>
      <Text style={s.meta}>
        {fmt(bins[active][0])}
        {bins[active].length > 1
          ? " – " + fmt(bins[active].slice(-1)[0])
          : ""}{" "}
        · {values[active]} views
      </Text>
      <View style={{ height: 146 }}>
        <Svg
          width="100%"
          height={146}
          viewBox="0 0 320 146"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#459cff" stopOpacity=".32" />
              <Stop offset="1" stopColor="#459cff" stopOpacity=".02" />
            </LinearGradient>
          </Defs>
          {[12, 54, 96, 138].map((y) => (
            <Path
              key={y}
              d={"M0 " + y + "H320"}
              stroke="#e9edf6"
              strokeDasharray="4 4"
            />
          ))}
          <Path
            d={
              "M0 138 " +
              values
                .map(
                  (v, i) =>
                    "L" +
                    (320 * i) / (values.length - 1) +
                    " " +
                    (138 - (126 * v) / max),
                )
                .join(" ") +
              " L320 138 Z"
            }
            fill="url(#area)"
          />
          <Polyline
            points={values
              .map(
                (v, i) =>
                  (320 * i) / (values.length - 1) +
                  "," +
                  (138 - (126 * v) / max),
              )
              .join(" ")}
            fill="none"
            stroke="#2385ee"
            strokeWidth={2}
          />
        </Svg>
        <View style={[StyleSheet.absoluteFill, { flexDirection: "row" }]}>
          {values.map((n, i) => (
            <Pressable
              key={i}
              style={{
                flex: 1,
                backgroundColor: i === active ? "#247ef30c" : "transparent",
              }}
              accessibilityLabel={n + " views"}
              onPress={() => set(i)}
            />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={s.meta}>{fmt(dates[0])}</Text>
        <Text style={s.meta}>Today · UTC</Text>
      </View>
    </View>
  );
}
