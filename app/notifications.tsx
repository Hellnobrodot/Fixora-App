import {ContentSkeleton} from "../components/ContentSkeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Text,
  View,
  StyleSheet,
  ActivityIndicator,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import A, { FadeInDown, LinearTransition } from "react-native-reanimated";
import { Pressable } from "../components/TouchFeedback";
import {useUpdateReader} from "../components/UpdateReader";
import { Image } from "../components/DeviceImage";
import { IconButton } from "../components/IconButton";
import { Scene } from "../components/Scene";
import { useCachedRows } from "../data/screenCache";
import { type Notice, plainNotice, noticeTitle, target } from "../data/alerts";
import { supabase } from "../supabase";
import { nativePush, testPhoneAlert } from "../data/push";
import { colors } from "../constants/theme";
type Row = Notice & {
  k: string;
  size: number;
  unread: boolean;
  created_at: string;
  person?: string;
  photo?: string;
  handle?: string;
};
function relative(stamp: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(stamp)) / 60000),
  );
  return minutes < 1
    ? "Now"
    : minutes < 60
      ? minutes + "m"
      : minutes < 1440
        ? Math.floor(minutes / 60) + "h"
        : minutes < 10080
          ? Math.floor(minutes / 1440) + "d"
          : new Date(stamp).toLocaleDateString();
}
function summary(n: Row) {
  const name = plainNotice(n.person || n.handle, "Someone"),
    who =
      name +
      (n.size > 1
        ? " and " + (n.size - 1) + (n.size === 2 ? " other" : " others")
        : "");
  switch (n.type) {
    case "like":
      return (
        who + " liked your " + (n.entity_type === "story" ? "story" : "post")
      );
    case "follow":
      return who + " followed you";
    case "repost":
      return who + " shared your post";
    case "comment":
      return name + " commented on your post";
    case "reply":
      return name + " replied to you";
    default:
      return noticeTitle(n);
  }
}
function Avatar({ item, small = false }: { item: Row; small?: boolean }) {
  const size = small ? 34 : 48;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#eaf2ff",
      }}
    >
      {item.photo || item.item_image ? (
        <Image
          source={{ uri: item.photo || item.item_image }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text style={[s.title, { color: colors.blue }]}>
          {(item.person || item.handle || "B")[0]?.toUpperCase()}
        </Text>
      )}
      {!small && (
        <View
          style={{
            position: "absolute",
            bottom: -3,
            right: -4,
            borderRadius: 14,
            borderWidth: 2,
            borderColor: "white",
            padding: 4,
            backgroundColor: item.type === "like" ? "#e53559" : colors.blue,
          }}
        >
          <Ionicons
            name={
              item.type === "like"
                ? "heart"
                : item.type === "follow"
                  ? "person-add"
                  : item.type === "repair_update"
                    ? "construct"
                    : item.type === "order_update"
                      ? "bag"
                      : item.entity_type === "live"
                        ? "radio"
                        : "chatbubble"
            }
            size={12}
            color="white"
          />
        </View>
      )}
    </View>
  );
}
async function page(bucket: string | null, skip: number) {
  const { data, error } = await supabase.rpc("home_activity", {
    bucket,
    skip_rows: skip,
  });
  if (error) throw error;
  return (data || []) as Row[];
}
function Members({ item }: { item: Row }) {
  const [rows, set] = useState<Row[]>([]),
    [error, fail] = useState(false),
    [busy, lock] = useState(false),
    readUpdate=useUpdateReader(), router = useRouter();
  async function more() {
    lock(true);
    fail(false);
    try {
      const result = await page(item.k, rows.length);
      set((old) => [
        ...old,
        ...result.filter((n) => !old.some((x) => x.id === n.id)),
      ]);
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void more();
  }, []);
  return (
    <A.View
      entering={FadeInDown.duration(180)}
      style={{
        marginLeft: 36,
        paddingHorizontal: 14,
        paddingBottom: 14,
        gap: 6,
      }}
    >
      {rows.map((n) => (
        <Pressable
          key={n.id}
          style={s.member}
          onPress={() => {
            if(target(n)==="/notifications" && !["like","follow","comment","reply","repost"].includes(n.type))return readUpdate(n);
            router.push(
              (n.actor_id && ["like","follow","comment","reply","repost"].includes(n.type) ? "/profile/" + n.actor_id : target(n)) as never,
            )
          }}
        >
          <Avatar item={n} small />
          <View style={{ flex: 1 }}>
            <Text style={s.title}>
              {plainNotice(n.person || n.handle, noticeTitle(n))}
            </Text>
            {!!n.message && <Text style={s.message}>{plainNotice(n.message)}</Text>}
          </View>
          <Text style={s.date}>{relative(n.created_at)}</Text>
        </Pressable>
      ))}
      {busy ? (
        <ActivityIndicator />
      ) : (
        (error || rows.length < item.size) && (
          <Pressable onPress={more}>
            <Text style={s.link}>{error ? "Retry" : "Show more"}</Text>
          </Pressable>
        )
      )}
      {item.type !== "follow" && (
        <Pressable onPress={() => target(item)==="/notifications"?readUpdate(item):router.push(target(item) as never)}>
          <Text style={s.link}>
            Open{" "}
            {item.entity_type === "parcel" || item.entity_type === "sale"
              ? "order"
              : item.entity_type || "details"}{" "}
            →
          </Text>
        </Pressable>
      )}
    </A.View>
  );
}
export default function Notifications() {
  const [rows, set, cached, uid] = useCachedRows<Row>("activity-v2"),
    readUpdate=useUpdateReader(), router = useRouter();
  const [open, expand] = useState(""),
    [error, fail] = useState(""),
    [busy, lock] = useState(!cached),
    [more, allow] = useState(false),
    [fresh, pull] = useState(false),
    [testing, test] = useState(false), [phoneInfo, info]=useState("");
  const version = useRef(0),
    running = useRef(false);
  const load = useCallback(
    async (skip = 0) => {
      if (!uid || (skip && running.current)) return;
      const ticket = ++version.current;
      running.current = true;
      try {
        const batch = await page(null, skip);
        if (ticket !== version.current) return;
        set((old) =>
          skip
            ? [...old, ...batch.filter((n) => !old.some((r) => r.k === n.k))]
            : batch,
        );
        allow(batch.length === 40);
        fail("");
      } catch {
        fail("Couldn’t refresh notifications. Pull down to retry.");
      } finally {
        if (ticket === version.current) {
          running.current = false;
          lock(false);
          pull(false);
        }
      }
    },
    [uid, set],
  );
  useEffect(() => {
    if (!uid) return;
    void load();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const channel = supabase
      .channel("activity-list-" + uid)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: "recipient_id=eq." + uid,
        },
        (e) => {
          if (e.eventType !== "DELETE" && e.new.type === "message") return;
          if (e.eventType === "UPDATE" && e.new.is_read) return;
          if (!pending)
            pending = setTimeout(() => {
              pending = undefined;
              void load();
            }, 400);
        },
      )
      .subscribe();
    return () => {
      version.current++;
      clearTimeout(pending);
      void supabase.removeChannel(channel);
    };
  }, [uid, load]);
  async function mark(item?: Row) {
    const stamp = item?.created_at || rows[0]?.created_at;
    if (!stamp) return;
    const { error } = await supabase.rpc("read_activity", {
      bucket: item?.k || null,
      through_time: stamp,
    });
    if (error) {
      fail("Couldn’t mark activity as read.");
      return;
    }
    set((old) =>
      old.map((n) =>
        (!item || n.k === item.k) && n.created_at <= stamp
          ? { ...n, unread: false }
          : n,
      ),
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
      <View style={[s.member, { paddingHorizontal: 14 }]}>
        <IconButton name="chevron-back" onPress={() => router.back()} />
        <Text style={{ fontFamily: "JakartaBold", fontSize: 21, flex: 1 }}>
          Notifications
        </Text>
        {uid && rows.length > 0 && (
          <Pressable onPress={() => mark()}>
            <Text style={s.link}>Read all</Text>
          </Pressable>
        )}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(n) => n.k}
        extraData={open}
        refreshing={fresh}
        onRefresh={() => {
          pull(true);
          void load();
        }}
        onEndReached={() => {
          if (more) void load(rows.length);
        }}
        ListHeaderComponent={
          <>
            {!!error && (
              <Text style={{ padding: 16, color: "#a42b36" }}>{error}</Text>
            )}
            {uid && (
              <View style={{paddingHorizontal:20,paddingVertical:10}}>
                <Pressable disabled={testing} onPress={async()=>{
                  if(!nativePush()){info("This installation cannot register Android push alerts. Check your Brelap build and Google Play services.");return;}
                  test(true);info("");
                  try{
                    const result=await testPhoneAlert(uid);
                    if(result==="settings"){
                      info("Allow notifications and turn on Brelap activity in Android settings.");
                      await Linking.openSettings();
                    }else info(result==="sent"?"Test queued. Check the Android notification tray.":"Please wait a minute between tests.");
                  }catch(e){
                    const message=String(e);
                    info(/firebase|fcm|sender/i.test(message)?"Firebase registration failed. Check Google Play services.":/timeout|timed out/i.test(message)?"Registration timed out. Check your connection and retry.":"Could not connect this phone to alerts. Tap to retry.");
                  }finally{test(false)}
                }}>
                  <Text style={s.link}>{testing?"Connecting…":"Test phone alerts"}</Text>
                </Pressable>
                {!!phoneInfo && <Text accessibilityLiveRegion="polite">{phoneInfo}</Text>}
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          busy && uid ? (
            <ContentSkeleton kind="rows" count={3}/>
          ) : (
            <View style={{ alignItems: "center", padding: 30 }}>
              <Scene name="alerts" />
              <Text style={s.title}>
                {uid ? "You’re all caught up" : "Sign in to see updates"}
              </Text>
            </View>
          )
        }
        renderItem={({ item: n }) => (
          <A.View layout={LinearTransition.duration(160)}>
            <Pressable
              style={[s.row, n.unread && { backgroundColor: "#f1f7ff" }]}
              onPress={() => {
                if (n.unread) void mark(n);
                if (n.size > 1) expand(open === n.k ? "" : n.k);
                else if(target(n)==="/notifications" && n.type!=="follow")readUpdate(n);
                else
                  router.push(
                    (n.type === "follow" && n.actor_id
                      ? "/profile/" + n.actor_id
                      : target(n)) as never,
                  );
              }}
            >
              <Avatar item={n} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.title}>{summary(n)}</Text>
                {!!n.message && n.type !== "like" && n.type !== "follow" && (
                  <Text
                    numberOfLines={open === n.k ? undefined : 3}
                    style={s.message}
                  >
                    {plainNotice(n.message)}
                  </Text>
                )}
                <Text style={s.date}>
                  {relative(n.created_at)}
                  {n.size > 1
                    ? "   ·   " +
                      n.size +
                      " " +
                      (n.type === "like"
                        ? "likes"
                        : n.type === "follow"
                          ? "followers"
                          : "updates")
                    : ""}
                </Text>
              </View>
              {!!n.item_image && (
                <Image
                  source={{ uri: n.item_image }}
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 12,
                    backgroundColor: "white",
                  }}
                  resizeMode="contain"
                />
              )}
              {n.size > 1 ? (
                <Ionicons
                  name={open === n.k ? "chevron-up" : "chevron-down"}
                  size={18}
                />
              ) : n.unread ? (
                <View
                  style={{
                    backgroundColor: colors.blue,
                    width: 8,
                    height: 8,
                    borderRadius: 8,
                  }}
                />
              ) : null}
            </Pressable>
            {open === n.k && <Members key={n.id} item={n} />}
          </A.View>
        )}
      />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  member: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingVertical: 8,
  },
  row: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: "row",
    gap: 15,
    alignItems: "center",
  },
  title: {
    fontFamily: "JakartaBold",
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  message: {
    fontFamily: "Jakarta",
    color: "#414b57",
    fontSize: 14,
    lineHeight: 20,
  },
  date: { color: "#687282", fontSize: 12, fontFamily: "JakartaSemi" },
  link: {
    fontFamily: "JakartaBold",
    fontSize: 14,
    color: colors.blue,
    paddingVertical: 12,
  },
});
