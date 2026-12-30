import {read,save as saveSnapshot,currentAccount} from "../../../data/device"
import {Image} from "../../../components/DeviceImage"
import {Dialog as Alert} from "../../../components/Dialogs"
import { Ink } from "../../../components/Swipe";
import { Animated } from "react-native";
import { Scene } from "../../../components/Scene";
import { useRef, useEffect, useState } from "react";
import { FilledIcon as Ionicons } from "../../../components/FilledIcon";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, ScrollView } from "../../../components/TouchFeedback";
import {
  useWindowDimensions,
  ActivityIndicator,


  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../../../constants/theme";
import {
  getProfile,
  listProfileConnections,
  setUserFollow,
} from "../../../data/fixoraRepository";
import { useAuth } from "../../../data/AuthContext";

type ConnectionType = "followers" | "following";
export default function ProfileConnectionsPage() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string | string[];
    type?: string | string[];
  }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id || "";
  const rawType = Array.isArray(params.type) ? params.type[0] : params.type;
  const [type, setType] = useState<ConnectionType>(
    rawType === "following" ? "following" : "followers",
  );
  const { width } = useWindowDimensions(),
    x = useRef(new Animated.Value(type === "following" ? width : 0)).current,
    pager = useRef<ScrollView>(null);
  useEffect(() => {
    pager.current?.scrollTo({
      x: rawType === "following" ? width : 0,
      animated: false,
    });
  }, [width, rawType]);
  const { session } = useAuth();
  const [cached]=useState(()=>read<any>("connections:"+id)); const [profile, setProfile] = useState<any>(cached?.owner);
  const [lists, setLists] = useState<Record<ConnectionType, any[]>>(cached?.lists||{
    followers: [],
    following: [],
  });
  const rows = lists[type];
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(!cached);
    setError("");
    Promise.all([
      getProfile(id),
      listProfileConnections(id, "followers"),
      listProfileConnections(id, "following"),
    ])
      .then(([owner, followers, following]) => {
        if (!active) return;
        saveSnapshot("connections:"+id,{owner,lists:{followers,following}},session?.user.id);setProfile(owner);
        setLists({ followers, following });
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load this list.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const toggleFollow = async (person: any) => {
    if (busyId) return;
    if (!session?.user.id) {
      router.push("/sign-in" as never);
      return;
    }
    const next = !person.is_following;
    setBusyId(String(person.id));
    try {
      await setUserFollow(String(person.id), next);
      setLists((current) => {
        const update = (items: any[]) =>
          items.map((row) =>
            row.id === person.id ? { ...row, is_following: next } : row,
          );
        const following =
          id !== session.user.id
            ? update(current.following)
            : next
              ? [
                  { ...person, is_following: true },
                  ...current.following.filter((r) => r.id !== person.id),
                ]
              : current.following.filter((r) => r.id !== person.id);
        return { followers: update(current.followers), following };
      });
    } catch (reason) {
      Alert.alert(
        "Follow not updated",
        reason instanceof Error ? reason.message : "Please try again.",
      );
    } finally {
      setBusyId("");
    }
  };
  const title = profile?.full_name || profile?.username || "Brelap member";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            {rows.length + (type === "followers" ? " Followers" : " Following")}
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.tabs}>
        <Ink x={x} width={width} count={2} />
        {(["followers", "following"] as ConnectionType[]).map((tab) => (
          <Pressable
            key={tab}
            onPress={() =>
              pager.current?.scrollTo({
                x: tab === "following" ? width : 0,
                animated: true,
              })
            }
            style={[styles.tab, false]}
          >
            <Text
              style={[styles.tabText, type === tab && styles.activeTabText]}
            >
              {tab === "followers" ? "Followers" : "Following"}
            </Text>
          </Pressable>
        ))}
      </View>
      {loading ? (
        <ActivityIndicator color={colors.blue} style={{ marginTop: 35 }} />
      ) : error&&!profile ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onLayout={() =>
            pager.current?.scrollTo({
              x: type === "following" ? width : 0,
              animated: false,
            })
          }
          scrollEventThrottle={16}
          onScroll={(e) => {
            x.setValue(e.nativeEvent.contentOffset.x);
            setType(
              e.nativeEvent.contentOffset.x >= width / 2
                ? "following"
                : "followers",
            );
          }}
        >
          {(["followers", "following"] as ConnectionType[]).map((key) => (
            <ScrollView
              key={key}
              style={{ width }}
              showsVerticalScrollIndicator={false}
            >
              {lists[key].map((person) => {
                const name =
                  person.full_name || person.username || "Brelap member";
                const handle = person.username ? "@" + person.username : "";
                return (
                  <View key={String(person.id)} style={styles.personRow}>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: "/profile/[id]",
                          params: { id: String(person.id) },
                        } as never)
                      }
                      style={styles.personMain}
                    >
                      {person.avatar_url ? (
                        <Image
                          source={{ uri: person.avatar_url }}
                          style={styles.avatar}
                        />
                      ) : (
                        <View style={[styles.avatar, styles.avatarFallback]}>
                          <Ionicons
                            name="person"
                            size={22}
                            color={colors.muted}
                          />
                        </View>
                      )}
                      <View style={styles.personCopy}>
                        <View style={styles.nameRow}>
                          <Text style={styles.personName} numberOfLines={1}>
                            {name}
                          </Text>
                          {person.is_verified && (
                            <View style={styles.badge}>
                              <Ionicons
                                name="checkmark"
                                size={10}
                                color="#fff"
                              />
                            </View>
                          )}
                        </View>
                        {!!handle && (
                          <Text style={styles.handle} numberOfLines={1}>
                            {handle}
                          </Text>
                        )}
                        {!!person.bio && (
                          <Text style={styles.bio} numberOfLines={2}>
                            {person.bio}
                          </Text>
                        )}
                      </View>
                    </Pressable>
                    {person.id !== session?.user.id && (
                      <Pressable
                        disabled={busyId === String(person.id)}
                        onPress={() => void toggleFollow(person)}
                        style={[
                          styles.followButton,
                          person.is_following && styles.followingButton,
                        ]}
                      >
                        <Text
                          style={[
                            styles.followText,
                            person.is_following && styles.followingText,
                          ]}
                        >
                          {busyId === String(person.id)
                            ? "…"
                            : person.is_following
                              ? "Following"
                              : "Follow"}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
              {!lists[key].length && (
                <>
                  <Scene name={key} />
                  <Text style={styles.empty}>
                    {key === "followers"
                      ? "No followers yet."
                      : "Not following anyone yet."}
                  </Text>
                </>
              )}{" "}
            </ScrollView>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  header: {
    height: 62,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  headerText: { flex: 1 },
  title: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 2 },
  headerSpacer: { width: 24 },
  tabs: {
    height: 48,
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  activeTab: { borderBottomColor: colors.ink },
  tabText: { color: colors.muted, fontSize: 14, fontWeight: "700" },
  activeTabText: { color: colors.ink },
  personRow: {
    minHeight: 92,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  personMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.soft,
  },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  personCopy: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  personName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  badge: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  handle: { color: colors.muted, fontSize: 12, marginTop: 2 },
  bio: { color: colors.ink, fontSize: 13, lineHeight: 18, marginTop: 7 },
  followButton: {
    minWidth: 91,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 21,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  followingButton: {
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  followText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  followingText: { color: colors.ink },
  empty: {
    color: colors.muted,
    textAlign: "center",
    padding: 32,
    fontSize: 14,
  },
  error: { color: "#D74747", textAlign: "center", padding: 20, fontSize: 13 },
});
