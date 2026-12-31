import {useCachedRows} from "../data/screenCache";
import { Image } from "./DeviceImage";
import { Dialog as Alert } from "./Dialogs";
import { useState, useCallback } from "react";
import { Pressable, ScrollView } from "./TouchFeedback";
import { Text, View, StyleSheet, useWindowDimensions } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import Motion, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { MediaPreview, isVideoMedia } from "./MediaPreview";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import {
  followingIds,
  setUserFollow,
  suggestedPros,
} from "../data/fixoraRepository";
function Heading({ name, close }: { name: string; close: () => void }) {
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
        paddingVertical: 12,
      }}
    >
      <FilledIcon
        name={name === "Reels" ? "film" : "people"}
        color={colors.ink}
        size={23}
      />
      <Text style={[s.heading, { flex: 1 }]}>{name}</Text>
      <Pressable
        accessibilityLabel={"Dismiss " + name}
        hitSlop={12}
        onPress={close}
      >
        <FilledIcon name="close" color={colors.muted} size={22} />
      </Pressable>
    </View>
  );
}
export function Suggestions() {
  const router = useRouter(),
    { session } = useAuth(),
    [saved, storeRows] = useCachedRows<Awaited<ReturnType<typeof suggestedPros>>[number]>("suggested-pros"),
    [guest, showGuest] = useState<Awaited<ReturnType<typeof suggestedPros>>>([]),
    list=session?saved:guest, set=session?storeRows:showGuest,
    [hidden, hide] = useState(false),
    [busy, lock] = useState(""),
    [following, store] = useState(new Set<string>());
  const w = Math.min(156, useWindowDimensions().width * 0.42);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      Promise.all([
        suggestedPros(),
        session ? followingIds() : Promise.resolve(new Set<string>()),
      ])
        .then(([rows, f]) => {
          if (live) {
            set(
              rows.filter(
                (r) =>
                  r.role === "Repairer" &&
                  r.id !== session?.user.id &&
                  !f.has(r.id),
              ),
            );
            store(f);
          }
        })
        .catch(() => {
          // A temporary connection failure leaves previous suggestions visible.
        });
      return () => {
        live = false;
      };
    }, [session?.user.id]),
  );
  async function follow(id: string) {
    if (!session) return router.push("/sign-in");
    if (busy) return;
    lock(id);
    try {
      await setUserFollow(id, true);
      store((prev) => new Set([...prev, id]));
    } catch (e: any) {
      Alert.alert("Could not follow", e.message);
    } finally {
      lock("");
    }
  }
  if (hidden || !list.length) return null;
  return (
    <Motion.View entering={FadeInDown.duration(300)} style={s.section}>
      <Heading name="Suggested repairers" close={() => hide(true)} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={w + 12}
        decelerationRate="fast"
      >
        {list.map((person) => (
          <Motion.View
            layout={LinearTransition.duration(260)}
            key={person.id}
            style={[s.card, { width: w }]}
          >
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/profile/[id]",
                  params: { id: person.id },
                })
              }
            >
              {person.photo ? (
                <Image
                  source={{ uri: person.photo }}
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: 41,
                    alignSelf: "center",
                    marginTop: 12,
                  }}
                />
              ) : (
                <View
                  style={{
                    height: 82,
                    width: 82,
                    borderRadius: 41,
                    alignSelf: "center",
                    marginTop: 12,
                    backgroundColor: colors.soft,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <FilledIcon
                    name={person.role === "Vendor" ? "storefront" : "construct"}
                    size={60}
                    color={colors.blue}
                  />
                </View>
              )}
              <View style={{ padding: 12 }}>
                <Text
                  numberOfLines={1}
                  style={[s.heading, { textAlign: "center", fontSize: 14 }]}
                >
                  {person.name}
                </Text>
              </View>
            </Pressable>
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                padding: 10,
                paddingTop: 0,
              }}
            >
              <Pressable
                disabled={following.has(person.id) || !!busy}
                style={[s.button, { backgroundColor: colors.blue }]}
                onPress={() => follow(person.id)}
              >
                <Text style={[s.label, { color: "white" }]}>
                  {following.has(person.id)
                    ? "Following"
                    : busy === person.id
                      ? "…"
                      : "Follow"}
                </Text>
              </Pressable>
            </View>
          </Motion.View>
        ))}
      </ScrollView>
    </Motion.View>
  );
}
export function Reels({
  posts,
  open,
  active,
}: {
  posts: { images: string[]; id: string; name: string }[];
  open: (id: string, index: number, uri: string) => void;
  active: boolean;
}) {
  const [hidden, hide] = useState(false),
    [first, set] = useState(0),
    w = Math.min(246, useWindowDimensions().width * 0.59);
  const items = posts
    .flatMap((p) => p.images.map((uri, index) => ({ uri, index, p })))
    .filter((i) => isVideoMedia(i.uri))
    .slice(0, 10);
  if (hidden || !items.length) return null;
  return (
    <View style={s.section}>
      <Heading name="Reels" close={() => hide(true)} />
      <ScrollView
        horizontal
        snapToInterval={w + 12}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onScroll={(e) =>
          set(Math.round(e.nativeEvent.contentOffset.x / (w + 12)))
        }
        scrollEventThrottle={100}
      >
        {items.map(({ p, index, uri }, i) => (
          <Pressable
            key={p.id + index}
            onPress={() => open(p.id, index, uri)}
            style={[
              s.card,
              { width: w, height: w * 1.58, backgroundColor: colors.ink },
            ]}
          >
            <MediaPreview
              uri={uri}
              style={StyleSheet.absoluteFill}
              playing={active && Math.abs(first - i) <= 1}
              muted
              paused
            />
            <View
              style={{
                position: "absolute",
                bottom: 12,
                left: 10,
                right: 10,
                backgroundColor: "#0009",
                borderRadius: 12,
                padding: 9,
              }}
            >
              <Text style={[s.label, { color: "white" }]} numberOfLines={1}>
                ▶ {p.name}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  heading: { fontFamily: "JakartaBold", fontSize: 17, color: colors.ink },
  sub: {
    color: colors.muted,
    fontSize: 14,
    fontFamily: "JakartaSemi",
    marginTop: 4,
  },
  section: {
    marginHorizontal: -18,
    paddingHorizontal: 14,
    paddingBottom: 16,
    borderBottomWidth: 6,
    borderColor: colors.line,
  },
  card: {
    marginRight: 12,
    borderRadius: 18,
    borderColor: colors.line,
    borderWidth: 1,
    overflow: "hidden",
  },
  button: {
    backgroundColor: colors.soft,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    flex: 1,
  },
  label: { fontFamily: "JakartaBold", fontSize: 14, color: colors.ink },
});
