import { CardBackdrop } from "./CardBackdrop";
import {Cover} from "./Academy";
import { useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Image } from "./DeviceImage";
import { FilledIcon as Icon } from "./FilledIcon";
import { MediaPreview, isVideoMedia } from "./MediaPreview";
import { Pressable } from "./TouchFeedback";
import { colors } from "../constants/theme";
import { Character } from "./CharacterPack";
import { StudioArt } from "./StudioArt";
import { usePreferences } from "../data/localPreferences";
import { listPublishedTutorials } from "../data/fixoraRepository";
import { LiveRooms } from "./LiveRooms";
import { Scene } from "./Scene";
const blue = colors.blue;
export function Thumb({
  item,
  active = false,
  wide = false,
  poster = false,
}: {
  item: any;
  active?: boolean;
  wide?: boolean;
  poster?: boolean;
}) {
  const uri = item?.media_urls?.[0] || item?.cover_url,
    focus = useIsFocused(),
    autoplay = usePreferences().autoplay;
  return (
    <View
      style={[
        s.thumb,
        wide && { width: "100%", height: "100%", borderRadius: 0 },
      ]}
    >
      {uri ? (
        <MediaPreview
          uri={uri}
          style={{ width: "100%", height: "100%" }}
          muted
          playing={(poster || active) && focus}
          paused={!active || !autoplay}
        />
      ) : (
        <Image source={require("../assets/studio/note.png")} resizeMode="contain" style={{width:"90%",height:"90%"}} />
      )}
      {uri && isVideoMedia(uri) && (
        <View style={s.play}>
          <Icon name="play" size={11} color="white" />
        </View>
      )}
    </View>
  );
}
export function PostRow({
  x,
  i,
  open,
  sub,
}: {
  x: any;
  i: number;
  open: (p: string) => void;
  sub?: string;
}) {
  return (
    <Pressable style={s.line} onPress={() => open("/community?post=" + x.id)}>
      {!sub && <Text style={s.small}>{i + 1}</Text>}
      <Thumb item={x} poster={i < 3} active={i === 0} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={s.label} numberOfLines={2}>
          {x.title || x.body || x.username || "Media post"}
        </Text>
        <Text style={s.small}>{sub || x.n + (Number(x.n) === 1 ? " view" : " views")}</Text>
      </View>
      <Icon name="chevron-forward" size={15} color="#a2a5aa" />
    </Pressable>
  );
}
export function PhotoGrid({
  items,
  open,
}: {
  items: any[];
  open: (p: string) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2 }}>
      {items.map((x, i) => (
        <Pressable
          style={{ width: "32.8%", aspectRatio: 0.79, overflow: "hidden" }}
          key={x.id + i}
          onPress={() => open("/community?post=" + x.id)}
        >
          <Thumb wide item={x} poster={i < 3} active={i === 0} />
          {!x.media_urls?.length && (
            <View
              style={{ position: "absolute", bottom: 5, left: 6, right: 6 }}
            >
              <Text style={s.small} numberOfLines={2}>
                {x.title}
              </Text>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}
export function Banner({
  title,
  copy,
  press,
  image = 0,
}: {
  title: string;
  copy: string;
  press: () => void;
  image?: number;
}) {
  return (
    <Pressable
      style={[
        s.banner,
        {
          backgroundColor: image === 3 ? "#DCEFFF" : "#E3EBFF",
        },
      ]}
      onPress={press}
    ><CardBackdrop radius={14} pattern="ribbon" strength={0.42} />
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={s.bold}>{title}</Text>
        <Text style={s.small}>{copy}</Text>
        <Text style={[s.label, { color: blue, marginTop: 5 }]}>Explore ›</Text>
      </View>
      <View pointerEvents="none" style={{transform: [{scaleX: image === 3 ? -1 : 1}, {rotate: image === 3 ? "-6deg" : "4deg"}]}}>
        <Character index={image === 3 ? 0 : 2} size={104} />
      </View>
    </Pressable>
  );
}
export function StudioHome({
  d,
  open,
  summary,
  pro,
}: {
  d: any;
  open: (x: string) => void;
  summary: any;
  pro: boolean;
}) {
  const [live, set] = useState(false),
    [topic, change] = useState(0),
    [lessons, load] = useState<any[]>([]);
  useEffect(() => {
    let ok = true;
    listPublishedTutorials()
      .then((rows) => {
        if (ok) load(rows || []);
      })
      .catch(() => {});
    return () => {
      ok = false;
    };
  }, []);
  const topics: any[] = d?.trending || [];
  const people = [
    ...new Map(
      topics.filter((x) => x.author_id).map((x) => [x.author_id, x]),
    ).values(),
  ];
  const tags = [
    ...new Set<string>(
      topics.flatMap(
        (x) => String(x.title || "").match(/#[^\s#.,!?;:]+/g) || [],
      ),
    ),
  ];
  const section = (name: string, route: string) => (
    <Pressable
      style={[s.line, { paddingVertical: 0, justifyContent: "space-between" }]}
      onPress={() => open(route)}
    >
      <Text style={s.bold}>{name}</Text>
      <Icon name="chevron-forward" size={16} color="#9195a1" />
    </Pressable>
  );
  return (
    <>
      <View
        style={{
          backgroundColor: "white",
          flexDirection: "row",
          marginHorizontal: -12,
          marginTop: -6,
        }}
      >
        {["Posts", "LIVE"].map((x, i) => (
          <Pressable
            key={x}
            onPress={() => set(!!i)}
            style={{ flex: 1, alignItems: "center" }}
          >
            <Text
              style={[
                s.label,
                {
                  paddingVertical: 12,
                  paddingHorizontal: 25,
                  color: live === !!i ? "#101219" : "#85858d",
                  borderBottomWidth: live === !!i ? 2 : 0,
                },
              ]}
            >
              {x}
            </Text>
          </Pressable>
        ))}
      </View>
      {live ? (
        <>
          <View style={s.card}><CardBackdrop radius={14} pattern="silk" strength={0.29} />
            <StudioArt name="classes" size={185} />
            <Text style={s.title}>Live center</Text>
            <Text style={s.small}>
              Go live from your workshop or schedule a broadcast.
            </Text>
            <LiveRooms composer />
            {section("Live analytics", "Live center")}
          </View>
        </>
      ) : (
        <>
          {summary}
          {d?.top?.some((x: any) => x.media_urls?.length) && (
            <Pressable
              onPress={() => open("Top posts")}
              style={[
                s.card,
                { flexDirection: "row", alignItems: "center", gap: 12 },
              ]}
            ><CardBackdrop radius={14} pattern="orbit" strength={0.29} />
              <Thumb
                active
                item={d.top.find((x: any) => x.media_urls?.length)}
              />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.bold}>Your top content</Text>
                <Text numberOfLines={2} style={s.small}>
                  {d.top.find((x: any) => x.media_urls?.length).title ||
                    "Review your recent posts"}
                </Text>
                <Text style={[s.label, { color: blue }]}>View insights</Text>
              </View>
              <Icon name="chevron-forward" size={17} />
            </Pressable>
          )}
          <View style={s.card}><CardBackdrop radius={14} pattern="ribbon" strength={0.18} />
            {section("Monetization", "Monetization")}
            <View style={{ flexDirection: "row", gap: 9 }}>
              {[
                [
                  "Services",
                  "List your repairs and set your prices.",
                  "#DCE9FF",
                  "/services-manage",
                ],
                [
                  "Shop",
                  "Sell devices and accessories.",
                  "#D6F3FF",
                  "/vendor-shop",
                ],
              ].map(([title, copy, bg, path], i) => (
                <Pressable
                  key={title}
                  disabled={!d}
                  onPress={() =>
                    open(
                      !pro
                        ? "Monetization"
                        : i && d.role !== "vendor"
                          ? "/profile/join"
                          : path,
                    )
                  }
                  style={{
                    flex: 1,
                    borderRadius: 13,
                    backgroundColor: bg,
                    padding: 13,
                    gap: 6,
                  }}
                >
                  <CardBackdrop radius={13} pattern={i ? "silk" : "ribbon"} strength={0.52} />
                  <Icon name={i ? "storefront" : "construct"} size={22} color="#174A99" />
                  <Text style={s.bold}>{title}</Text>
                  <Text style={[s.small, { flex: 1, color: "#263140" }]}>
                    {copy}
                  </Text>
                  <View style={s.pill}>
                    <Text style={s.label}>{pro ? "View details" : "Join"}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row" }}>
              {[
                ["briefcase", "Business suite", "Business suite"],
                ["wallet", "Payments", "/profile/payments"],
                ["megaphone", "Promote", "Promote"],
                ["radio", "Live center", "Live center"],
              ].map(([icon, t, path]) => (
                <Pressable
                  key={t}
                  style={{ flex: 1, alignItems: "center", gap: 6 }}
                  onPress={() => open(path)}
                >
                  <View
                    style={{
                      padding: 9,
                      borderRadius: 10,
                      backgroundColor: "#f5f5f6",
                    }}
                  >
                    <Icon name={icon as any} size={19} />
                  </View>
                  <Text
                    style={[
                      s.small,
                      { fontSize: 13, textAlign: "center", color: "#151620" },
                    ]}
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Banner
            title="Promote a post"
            copy="Share your work and see how it performs."
            press={() => open("Promote")}
          />
          <View style={s.card}><CardBackdrop radius={14} pattern="glass" strength={0.29} />
            {section("Inspiration", "Inspiration")}
            <View style={{ flexDirection: "row", gap: 6 }}>
              {["Topics", "Posts", "Creators"].map((x, i) => (
                <Pressable
                  key={x}
                  onPress={() => change(i)}
                  style={[
                    s.pill,
                    { backgroundColor: i === topic ? "#17181d" : "#f4f5f7" },
                  ]}
                >
                  <Text
                    style={[
                      s.label,
                      { color: i === topic ? "white" : "#292b34" },
                    ]}
                  >
                    {x}
                  </Text>
                </Pressable>
              ))}
            </View>
            {topic === 1 ? (
              <PhotoGrid items={topics.slice(0, 6)} open={open} />
            ) : topic === 2 ? (
              people.slice(0, 5).map((x) => (
                <Pressable
                  key={x.author_id}
                  style={s.line}
                  onPress={() => open("/profile/" + x.author_id)}
                >
                  {x.avatar_url ? (
                    <Image style={s.avatar} source={{ uri: x.avatar_url }} />
                  ) : (
                    <Icon name="person-circle" size={37} />
                  )}
                  <Text style={s.label}>@{x.username}</Text>
                </Pressable>
              ))
            ) : (
              (tags.length
                ? tags
                : topics.map((x) => x.title || "@" + x.username)
              )
                .slice(0, 6)
                .map((tag, i) => {
                  const x = tags.length
                    ? topics.find((x) => x.title?.includes(tag))
                    : topics[i];
                  return (
                    <Pressable
                      key={i}
                      style={{
                        flexDirection: "row",
                        gap: 10,
                        alignItems: "center",
                      }}
                      onPress={() => open("/community?post=" + x.id)}
                    >
                      <Text style={s.small}>{i + 1}</Text>
                      <Text numberOfLines={1} style={[s.label, { flex: 1 }]}>
                        {tag}
                      </Text>
                      <Text style={s.small}>{x.n} {Number(x.n) === 1 ? "view" : "views"}</Text>
                    </Pressable>
                  );
                })
            )}
            {!topics.length && <Scene name="posts" />}
          </View>
          <View style={s.card}><CardBackdrop radius={14} pattern="silk" strength={0.29} />
            <Text style={s.bold}>More tools</Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 9,
              }}
            >
              {(
                [
                  [
                    "shield-checkmark",
                    "Account check",
                    "/profile/preferences?page=Security%20checkup",
                  ],
                  ["time", "Activity center", "Activity center"],
                  ["megaphone", "Promote", "Promote"],
                  ["gift", "Benefits", "Monetization"],
                  ["document-text", "Manage posts", "/profile/manage-posts"],
                  ["lock-closed", "Security", "Security and permissions"],
                ] as const
              ).map(([icon, t, path]) => (
                <Pressable key={t} style={s.tool} onPress={() => open(path)}><CardBackdrop radius={10} pattern="orbit" strength={0.29} />
                  <Icon name={icon} size={17} />
                  <Text numberOfLines={1} adjustsFontSizeToFit style={s.label}>
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={s.card}><CardBackdrop radius={14} pattern="ribbon" strength={0.18} />
            {section("Fixora Academy", "/learn")}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10 }}
            >
              {lessons.slice(0, 8).map((x) => (
                <Pressable
                  key={x.id}
                  style={{ width: 145, gap: 7 }}
                  onPress={() =>
                    open("/lesson?id="+x.id)
                  }
                >
                  <View
                    style={{
                      height: 114,
                      borderRadius: 12,
                      overflow: "hidden",
                    }}
                  >
                    <Cover item={x} />
                  </View>
                  <Text style={s.label} numberOfLines={2}>
                    {x.title}
                  </Text>
                </Pressable>
              ))}
              {!lessons.length &&
                [
                  [
                    "Repair courses",
                    "/learn",
                    require("../assets/home/fixora-home-banner.png"),
                  ],
                  [
                    "Workshop services",
                    "Business suite",
                    require("../assets/identities/cover1.jpg"),
                  ],
                ].map(([title, path, source]: any) => (
                  <Pressable
                    style={{ width: 145, gap: 7 }}
                    key={title}
                    onPress={() => open(path)}
                  >
                    <Image
                      source={source}
                      style={{ width: 145, height: 114, borderRadius: 12 }}
                    />
                    <Text style={s.label}>{title}</Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
          <Pressable
            onPress={() => open("/profile/me?compose=1")}
            style={{
              backgroundColor: blue,
              borderRadius: 30,
              padding: 15,
              flexDirection: "row",
              justifyContent: "center",
              gap: 9,
            }}
          >
            <Icon name="videocam" color="white" />
            <Text style={[s.label, { color: "white" }]}>Start creating</Text>
          </Pressable>
        </>
      )}
    </>
  );
}
const s = StyleSheet.create({
  title: { fontFamily: "JakartaBold", fontSize: 22, color: "#101116" },
  bold: { fontFamily: "JakartaBold", fontSize: 16, color: "#101116" },
  label: { fontFamily: "JakartaSemi", fontSize: 15, color: "#14151c" },
  small: {
    fontFamily: "JakartaSemi",
    fontSize: 14,
    lineHeight: 20,
    color: "#454c59",
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 8,
  },
  card: { backgroundColor: "white", padding: 15, gap: 15, borderRadius: 14 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 17,
    paddingRight: 8,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: "hidden",
  },
  tool: {
    width: "48.7%",
    alignItems: "center",
    flexDirection: "row",
    backgroundColor: "#f6f6f8",
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  pill: {
    borderRadius: 20,
    alignSelf: "flex-start",
    paddingHorizontal: 13,
    paddingVertical: 7,
    backgroundColor: "#ffffffd9",
  },
  thumb: {
    width: 61,
    height: 72,
    borderRadius: 8,
    backgroundColor: "#ebf2ff",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: { width: 35, height: 35, borderRadius: 18 },
  play: {
    position: "absolute",
    bottom: 4,
    left: 4,
    padding: 4,
    borderRadius: 15,
    backgroundColor: "#0007",
  },
});
