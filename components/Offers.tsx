import { WatchButton } from "./Watching";
import { followingIds, setUserFollow } from "../data/fixoraRepository";
import { colors } from "../constants/theme";
import { Pressable } from "./TouchFeedback";
import { useState, useCallback } from "react";
import { Text, View, ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { supabase } from "../supabase";
import { useCachedRows } from "../data/screenCache";
import { Reaction } from "./ReactionPack";
import { Image } from "./DeviceImage";
import { Btn, ui } from "./OrderKit";
import { Dialog } from "./Dialogs";
import { MediaPreview, isVideoMedia } from "./MediaPreview";
import { ProductThumb } from "./DeliveryHub";
export const templates = [
  "All phone repairs",
  "Samsung repairs",
  "Apple repairs",
  "Laptop repairs",
  "Tablet repairs",
  "Accessories & setup",
  "Screen replacement",
  "Battery replacement",
  "Charging port repair",
  "Camera replacement",
  "Water damage assessment",
  "Speaker repair",
  "iPhone account recovery",
  "Data transfer",
  "Laptop keyboard replacement",
  "SSD upgrade",
  "Screen protector installation",
  "Device diagnostics",
];
export function Art({
  title,
  image,
  cover = false,
}: {
  title: string;
  image?: string;
  cover?: boolean;
}) {
  const i = templates.indexOf(title);
  const [failed, setFailed] = useState<string>();
  const dimensions = cover
    ? { width: "100%" as const, aspectRatio: 1.65, borderRadius: 14 }
    : { width: 68, height: 68, borderRadius: 15 };
  return image && failed !== image ? (
    <Image
      source={{ uri: image }}
      style={dimensions}
      resizeMode="cover"
      onError={() => setFailed(image)}
    />
  ) : (
    <View
      style={{
        backgroundColor: ["#fff4dc", "#e5edff", "#e0f8ec", "#ffeaf6"][
          Math.max(i, 0) % 4
        ],
        ...dimensions,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Reaction
        index={
          [17, 3, 1, 2, 8, 9, 13, 0, 15, 10, 11, 12, 16, 5, 14, 4, 6, 7][i] ??
          17
        }
        size={54}
      />
    </View>
  );
}
export function cost(o: any) {
  return o.low
    ? "GH₵ " + o.low + (o.high ? " – " + o.high : "")
    : "Contact for price";
}
export function Offers({
  owner,
  market = false,
  refresh = 0,
  manage = false,
}: {
  owner?: string;
  market?: boolean;
  refresh?: number;
  manage?: boolean;
}) {
  const [rows, set, cached, uid] = useCachedRows<any>(
      "offers:" + (market ? "new" : owner || "mine"),
    ),
    router = useRouter();
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let active = true;
      let q = supabase
        .from("service_offers")
        .select("*")
        .order("created_at", { ascending: false });
      (market ? q.limit(8) : q.eq("owner_id", owner || uid)).then(
        ({ data }) => {
          if (active && data) set(data);
        },
      );
      return () => {
        active = false;
      };
    }, [uid, owner, market, refresh, set]),
  );
  if (!rows.length)
    return !market && cached ? (
      <Text style={ui.meta}>No published offers yet.</Text>
    ) : null;
  const cards = rows.map((o) => (
    <View
      key={o.id}
      style={[
        ui.card,
        { padding: 9, gap: 8 },
        market ? { width: 215 } : { width: "48.5%" },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        style={{ flexGrow: 1, gap: 7 }}
        onPress={() => router.push(("/services-manage?id=" + o.id) as never)}
      >
        <Art cover title={o.title} image={o.image} />
        <View
          style={{
            paddingHorizontal: 3,
            paddingBottom: 5,
            gap: 5,
            flexGrow: 1,
          }}
        >
          <Text style={[ui.title, { fontSize: 15 }]} numberOfLines={2}>
            {o.title}
          </Text>
          {!!o.details && (
            <Text style={ui.meta} numberOfLines={2}>
              {o.details}
            </Text>
          )}
          <Text style={[ui.accent, { color: colors.blue, marginTop: "auto" }]}>
            {cost(o)}
          </Text>
        </View>
      </Pressable>
      <WatchButton service={o.id} owner={o.owner_id} />
      {manage && uid === o.owner_id && (
        <Btn
          light
          label="Remove listing"
          onPress={() =>
            Dialog.alert(
              "Remove this listing?",
              "Existing orders will stay available.",
              [
                { text: "Cancel" },
                {
                  text: "Remove",
                  onPress: async () => {
                    const { error } = await supabase
                      .from("service_offers")
                      .delete()
                      .eq("id", o.id);
                    if (!error) set(rows.filter((r) => r.id !== o.id));
                    else
                      Dialog.alert("Could not remove listing", error.message);
                  },
                },
              ],
            )
          }
        />
      )}
    </View>
  ));
  return market ? (
    <>
      <Text style={ui.title}>New services</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10 }}
      >
        {cards}
      </ScrollView>
    </>
  ) : (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 12,
      }}
    >
      {cards}
    </View>
  );
}
export function MarketHighlights({
  mixed,
  rotation = 0,
}: { mixed?: React.ReactNode[]; rotation?: number } = {}) {
  const [following, updateFollow] = useState(new Set<string>());
  const [playing, play] = useState("");
  useFocusEffect(useCallback(() => () => play(""), []));
  const [rows, set, , uid] = useCachedRows<any>("weekly-picks"),
    router = useRouter();
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let active = true;
      followingIds()
        .then((x) => {
          if (active) updateFollow(x);
        })
        .catch(() => {});
      Promise.all([
        supabase.rpc("fixora_boundaries"),
        supabase.rpc("trending_sellers"),
        supabase
          .from("posts_feed")
          .select(
            "id,author_id,avatar_url,username,media_urls,like_count,comment_count,view_count",
          )
          .eq("visibility", "public")
          .gte("created_at", new Date(Date.now() - 604800000).toISOString())
          .order("view_count", { ascending: false })
          .limit(100),
      ]).then(async ([blocks, pros, posts]) => {
        if (active && blocks.data && pros.data && posts.data) {
          const blocked = new Set(blocks.data.map((r: any) => r.blocked_id));
          const clips = posts.data
            .filter((p) => !blocked.has(p.author_id))
            .map((p) => ({
              ...p,
              clip: p.media_urls?.find((x: string) => isVideoMedia(x)),
              rank: +p.view_count + 3 * p.like_count + 5 * p.comment_count,
            }))
            .filter((p) => p.clip)
            .sort((a, b) => b.rank - a.rank)
            .slice(0, 8);
          const ids = pros.data.map((p: any) => p.id);
          const { data: names } = ids.length
            ? await supabase
                .from("profiles")
                .select("id,full_name")
                .in("id", ids)
            : { data: [] };
          const display = new Map(
            names?.map((p: any) => [p.id, p.full_name] as const),
          );
          if (active)
            set([
              {
                pros: pros.data.map((p: any) => ({
                  ...p,
                  display: display.get(p.id),
                })),
                clips,
              },
            ]);
        }
      });
      return () => {
        active = false;
      };
    }, [uid, set]),
  );
  const rails = ["pros", "clips"].map((k, i) =>
    rows[0]?.[k]?.length ? (
      <View key={k} style={{ gap: 10 }}>
        <Text style={ui.title}>
          {i ? "Trending videos this week" : "Trending sellers"}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10 }}
        >
          {rows[0][k].map((p: any, j: number) => (
            <Pressable
              key={p.id}
              onPress={() =>
                router.push(
                  ((i ? "/community?post=" : "/profile/") + p.id) as never,
                )
              }
              style={[
                ui.card,
                {
                  alignItems: "center",
                  width: i ? 148 : 166,
                  padding: 14,
                  gap: 8,
                  borderRadius: 22,
                },
              ]}
            >
              {i ? (
                <Pressable
                  accessibilityLabel="Play video"
                  onPress={(e) => {
                    e.stopPropagation();
                    play(playing === p.id ? "" : p.id);
                  }}
                >
                  {playing === p.id ? (
                    <MediaPreview
                      uri={p.clip}
                      style={{ width: 124, height: 150, borderRadius: 12 }}
                      muted={false}
                    />
                  ) : (
                    <View>
                      <ProductThumb size={118} uri={p.avatar_url} />
                      <Text
                        style={{
                          position: "absolute",
                          bottom: 10,
                          left: 10,
                          color: "white",
                          backgroundColor: "#101a2bcc",
                          borderRadius: 10,
                          padding: 7,
                        }}
                      >
                        ▶ Play
                      </Text>
                    </View>
                  )}
                </Pressable>
              ) : (
                <View
                  style={{
                    width: 86,
                    height: 86,
                    borderRadius: 43,
                    overflow: "hidden",
                  }}
                >
                  <ProductThumb size={86} uri={p.avatar_url} />
                </View>
              )}
              <Text numberOfLines={1} style={ui.accent}>
                {i
                  ? "▶ @" + p.username
                  : "#" + (j + 1) + " " + (p.display || "Fixora seller")}
              </Text>
              {!i && p.id !== uid && (
                <Pressable
                  onPress={async (e) => {
                    e.stopPropagation();
                    const add = !following.has(p.id);
                    try {
                      await setUserFollow(p.id, add);
                      updateFollow((prev) => {
                        const next = new Set(prev);
                        if (add) next.add(p.id);
                        else next.delete(p.id);
                        return next;
                      });
                    } catch {
                      Dialog.alert("Could not change follow status");
                    }
                  }}
                  style={{
                    borderRadius: 18,
                    alignSelf: "stretch",
                    backgroundColor: following.has(p.id)
                      ? "#eff4fa"
                      : colors.blue,
                    padding: 10,
                  }}
                >
                  <Text
                    style={{
                      textAlign: "center",
                      color: following.has(p.id) ? colors.ink : "white",
                      fontWeight: "700",
                    }}
                  >
                    {following.has(p.id) ? "Following" : "Follow"}
                  </Text>
                </Pressable>
              )}
              {!!i && <Text style={ui.meta}>{p.view_count} views</Text>}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    ) : null,
  );
  const services = <Offers key="services" market />;
  if (!mixed)
    return (
      <View style={{ paddingHorizontal: 16, gap: 12, marginVertical: 10 }}>
        {services}
        {rails}
      </View>
    );
  const [suggestions, ...pairs] = mixed;
  const sections = [suggestions, services, ...rails];
  const order = sections
    .slice(rotation)
    .concat(sections.slice(0, rotation))
    .filter(Boolean);
  return (
    <View style={{ gap: 14, marginVertical: 10 }}>
      {pairs.map((pair, i) => (
        <View key={i} style={{ gap: 12 }}>
          {i === 0 && rotation % 2 === 1 && order[0]}
          {pair}
          {order[i + (rotation % 2)]}
        </View>
      ))}
    </View>
  );
}
