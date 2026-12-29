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
} from "lucide-react-native";
import Motion, { FadeInDown } from "react-native-reanimated";
import { Pressable } from "./TouchFeedback";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { Scene } from "./Scene";
import { LiveRooms } from "./LiveRooms";
import { colors } from "../constants/theme";
import { SafeAreaView } from "react-native-safe-area-context";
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
    [result, save] = useState<any>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [refresh, update] = useState(0);
  const go = (path: string) => router.push(path as never);
  const home = page === "Studio";
  const control = (title: string) =>
    "/profile/controls?page=" + encodeURIComponent(title);
  const open = (p: string) =>
    p.startsWith("/")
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
        const history = page === "Watch history",
          comments = page === "Comment history",
          likes = page === "Liked posts";
        if (history || comments || likes) {
          const date = history ? "viewed_at" : "created_at";
          const r = await supabase
            .from(history ? "post_views" : comments ? "comments" : "post_likes")
            .select("*")
            .eq(history ? "viewer_id" : comments ? "author_id" : "user_id", uid)
            .order(date, { ascending: false })
            .limit(100);
          if (r.error) throw r.error;
          const ids = (r.data || []).map((x) => x.post_id);
          if (ids.length) {
            const posts = await supabase
              .from("posts_feed")
              .select("id,body")
              .in("id", ids);
            if (posts.error) throw posts.error;
            items = (r.data || []).flatMap((x) => {
              const post = posts.data.find((y) => y.id === x.post_id);
              return post
                ? [
                    {
                      title: x.body || post.body || "Media post",
                      id: x.post_id,
                      date: new Date(x[date]).toLocaleString(),
                    },
                  ]
                : [];
            });
          }
        }
        if (live) save({ ...data, items, uid, days });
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
      <Icon size={20} color={blue} />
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
            backgroundColor: days === t ? blue : "white",
          }}
          onPress={() => choose(t)}
        >
          <Text
            style={{
              fontWeight: "600",
              fontSize: 12,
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
  const summary = panel(
    "Your last " + days + " days",
    <>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {[
          ["Views", d?.views, "Top posts"],
          ["Followers added", d?.newFollowers, "Audience"],
          ["Likes", d?.likes, "Analytics"],
        ].map(([label, value, target]) => (
          <Pressable
            key={label}
            onPress={() => open(target)}
            style={{ flex: 1, paddingVertical: 14 }}
          >
            <Text style={s.meta}>{label}</Text>
            <Text style={s.number}>{value ?? "—"}</Text>
          </Pressable>
        ))}
      </View>
      {home
        ? row(BarChart3, "View analytics", "Analytics")
        : row(
            MessageCircle,
            "Comments received",
            "Top posts",
            String(d?.comments),
          )}
    </>,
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
    Studio: (
      <>
        {summary}
        {panel(
          "Business tools",
          <>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
              {[
                [BriefcaseBusiness, "Business suite", "#e7f1ff"],
                [Wallet, "Monetization", "#e6f8f5"],
              ].map(([I, title, bg]: any) => (
                <Pressable
                  key={title}
                  style={{
                    flex: 1,
                    backgroundColor: bg,
                    borderRadius: 18,
                    padding: 14,
                    gap: 10,
                  }}
                  onPress={() => open(title)}
                >
                  <I color="#193d6f" />
                  <Text style={s.label}>{title}</Text>
                  <Text style={s.meta}>
                    {title === "Monetization"
                      ? pro
                        ? "View benefits"
                        : "Check eligibility"
                      : "Manage your work"}
                  </Text>
                </Pressable>
              ))}
            </View>
            {row(
              TrendingUp,
              "Promote",
              "Promote",
              "Share a post and track its performance",
            )}
            {row(FileText, "Manage posts", "/profile/manage-posts")}
            {row(Video, "Live center", "Live center")}
            {row(Plus, "Create a post", "/profile/me?compose=1")}
          </>,
        )}
        {panel(
          "Your tools",
          <>
            {row(History, "Activity center", "Activity center")}
            {row(Search, "Inspiration", "Inspiration", "Trending public posts")}
            {row(BookOpen, "Academy", "/learn")}
            {row(
              ShieldCheck,
              "Security and permissions",
              "Security and permissions",
            )}
            {row(Settings, "Settings and privacy", "/profile/settings")}
          </>,
        )}
      </>
    ),
    Inspiration: (
      <>
        {tabs}
        {panel(
          "Trending posts",
          d?.trending?.length ? (
            d.trending.map((x: any, i: number) =>
              row(
                TrendingUp,
                i + 1 + ". " + (x.title || "Media post"),
                "/community?post=" + x.id,
                x.n + " viewers",
              ),
            )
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
            d.top.map((x: any, i: number) =>
              row(
                FileText,
                i + 1 + ". " + (x.title || "Media post"),
                "/community?post=" + x.id,
                x.n + " views",
              ),
            )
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
        {panel("Broadcast", <LiveRooms composer />)}
        {panel(
          "Past broadcasts",
          d?.live?.length ? (
            d.live.map((x: any) => (
              <View style={s.row} key={x.started}>
                <Text style={{ flex: 1 }}>
                  {x.title}
                  {"\n"}
                  {new Date(x.started).toLocaleDateString()}
                </Text>
                <Text>Peak {x.peak}</Text>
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
    Monetization: panel(
      pro ? "Your benefits" : "Eligibility",
      <>
        <Scene name="services" />
        <Text style={s.label}>For verified vendors and repairers</Text>
        <Text style={s.meta}>
          List services, manage orders and track performance. Only verified
          businesses can access these earning tools.
        </Text>
        {pro ? (
          <>
            {row(Star, "Manage services", "/services-manage")}
            {row(BriefcaseBusiness, "Business suite", "Business suite")}
          </>
        ) : (
          row(ShieldCheck, "Apply for verification", "/profile/join")
        )}
      </>,
    ),
    "Activity center": panel(
      "Your activity",
      <>
        {row(History, "Watch history", "Watch history")}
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
          refreshing={busy}
          onRefresh={() => update((x) => x + 1)}
        />
      }
      contentContainerStyle={s.body}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {!home && (
          <Pressable hitSlop={12} onPress={() => router.back()}>
            <ArrowLeft color={colors.ink} />
          </Pressable>
        )}
        <Text style={{ flex: 1, fontFamily: "JakartaBold", fontSize: 22 }}>
          {home ? "Fixora Studio" : page}
        </Text>
        <Pressable
          accessibilityLabel="Settings"
          onPress={() => go("/profile/settings")}
        >
          <Settings color={colors.ink} />
        </Pressable>
      </View>
      {!!error && (
        <Pressable onPress={() => update((x) => x + 1)}>
          <Text>{error}</Text>
        </Pressable>
      )}
      {!uid
        ? row(Lock, "Sign in", "/sign-in")
        : !d
          ? null
          : content[page] ||
            panel(
              "Recent activity",
              d.items.length ? (
                d.items.map((x: any, i: number) => (
                  <View key={i}>
                    {row(FileText, x.title, "/community?post=" + x.id, x.date)}
                  </View>
                ))
              ) : (
                <Scene name="posts" />
              ),
            )}
    </ScrollView>
  );
  return home ? (
    body
  ) : (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f5f7fc" }}>
      {body}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  body: {
    backgroundColor: "#f5f7fc",
    flexGrow: 1,
    gap: 14,
    padding: 17,
    paddingBottom: 126,
  },
  card: { borderRadius: 22, padding: 17, backgroundColor: "white", gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingVertical: 9,
  },
  number: { fontFamily: "JakartaBold", fontSize: 22, color: colors.ink },
  h: { fontFamily: "JakartaBold", fontSize: 17, color: colors.ink },
  label: { fontFamily: "JakartaSemi", fontSize: 14, color: colors.ink },
  meta: { fontSize: 12, color: "#576479", lineHeight: 18 },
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
      <View style={{ height: 108, flexDirection: "row", gap: 3 }}>
        {values.map((n, i) => (
          <Pressable
            key={i}
            onPress={() => set(i)}
            accessibilityLabel={n + " views"}
            style={{ flex: 1, justifyContent: "flex-end" }}
          >
            <View
              style={{
                borderRadius: 5,
                height: n ? Math.max(5, (n * 108) / max) : 2,
                backgroundColor: i === active ? blue : "#b6d4ff",
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={s.meta}>{fmt(dates[0])}</Text>
        <Text style={s.meta}>Today · UTC</Text>
      </View>
    </View>
  );
}
