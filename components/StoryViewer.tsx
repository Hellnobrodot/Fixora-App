import {Image} from "./DeviceImage"
import {Dialog as Alert} from "./Dialogs"
import { Audience } from "./Activity";
import { formatPostTimestamp } from "../data/time";
import { authorIndex } from "./storyFlow";
import { useState, useEffect, useRef, useCallback } from "react";
import { Pressable } from "./TouchFeedback";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TextInput,
  Animated,

  AppState,
  Keyboard,

  useWindowDimensions,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import {
  getOrCreateConversation,
  recordStoryView,
  sendConversationMessage,
  setStoryLike,
} from "../data/fixoraRepository";
import { MediaPreview } from "./MediaPreview";
import { KeyboardDock } from "./Composer";
import { FilledIcon } from "./FilledIcon";
import { canReact, storyGesture } from "./storyFlow";
import { colors } from "../constants/theme";

type Story = {
  id: string;
  author_id: string;
  name: string;
  image: string;
  media_type?: string;
  caption: string;
  profile_avatar_url?: string;
  created_at?: string;
  likes_count: number;
  liked_by_me: boolean;
  view_count?: number;
};
type Props = {
  items: Story[];
  start: string;
  close: () => void;
  profile?: boolean;
  onReply?: (id: string) => void;
  watched?:(id:string)=>void; refresh: () => void;
};
export function StoryViewer(props: Props) {
  const [items] = useState(() => props.items.map((s) => ({ ...s })));
  const [index, go] = useState(() =>
    Math.max(
      0,
      items.findIndex((s) => s.id === props.start),
    ),
  );
  const [visible, show] = useState(index);
  useEffect(() => {
    for (const next of items.slice(index + 1, index + 3))
      if (next.image && next.media_type !== "video")
        Image.prefetch(next.image).catch(() => {});
  }, [index, items]);
  const close = () => {
    props.close();
    props.refresh();
  };
  if (!items[index]) return null;
  return (
    <Modal
      visible
      statusBarTranslucent
      animationType="fade"
      onRequestClose={close}
    >
      <SafeAreaProvider style={{ backgroundColor: "#101114" }}>
        {(index === visible ? [index] : [visible, index]).map((i) => {
          const item = items[i],
            active = i === index;
          return (
            <View
              key={item.id}
              pointerEvents={active ? "auto" : "none"}
              style={[
                StyleSheet.absoluteFill,
                { opacity: i === visible ? 1 : 0 },
              ]}
            >
              <Frame
                {...props}
                item={item}
                active={active}
                reveal={() => {
                  if (active) show(i);
                }}
                group={items.filter((s) => s.author_id === item.author_id)}
                close={close}
                move={(d, swipe) => {
                  if (!active) return;
                  const target =
                    swipe && !props.profile ? authorIndex(items, i, d) : i + d;
                  if (target >= items.length) close();
                  else go(Math.max(0, target));
                }}
              />
            </View>
          );
        })}
      </SafeAreaProvider>
    </Modal>
  );
}
function Frame({
  watched,item,
  group,
  active,
  reveal,
  close,
  move,
  profile,
  onReply,
}: Props & {
  item: Story;
  group: Story[];
  active: boolean;
  reveal: () => void;
  move: (d: number, swipe?: boolean) => void;
}) {
  const { session } = useAuth(),
    router = useRouter(),
    { width } = useWindowDimensions();
  const interactive = canReact(session?.user.id, item.author_id);
  const [held, hold] = useState(false),
    [typing, focus] = useState(false),
    [away, background] = useState(false),
    [sending, send] = useState(false),
    [draft, type] = useState(""),
    [liked, like] = useState(item.liked_by_me),
    [views, count] = useState(item.view_count || 0),
    [sent, confirm] = useState(false);
  const [loaded, ready] = useState(item.media_type === "text");
  const progress = useRef(new Animated.Value(0)).current,
    heart = useRef(new Animated.Value(0)).current;
  const touch = useRef({ t: 0, x: 0, y: 0 }),
    lastTap = useRef(0),
    elapsed = useRef(0),
    ended = useRef(false),
    pending = useRef(false),
    done = useRef(false);
  const [audience, showAudience] = useState(false);
  const bars = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const anim = Animated.timing(bars, {
      toValue: held ? 0 : 1,
      delay: held ? 400 : 0,
      duration: 130,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [held, bars]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const paused = audience || !active || held || typing || away || sending;
  const video = item.media_type === "video",
    pos = group.findIndex((s) => s.id === item.id);
  useEffect(() => {
    if (!active) return;
    if (loaded) {
      reveal();
      return;
    }
    if (paused) return;
    const timeout = setTimeout(() => move(1), 15000);
    return () => clearTimeout(timeout);
  }, [active, loaded, paused]);
  const advance = useRef(move);
  advance.current = move;
  const finish = useCallback(() => {
    if (!done.current) {
      done.current = true;
      advance.current(1);
    }
  }, []);
  useEffect(() => {
    done.current = false;
    const l = AppState.addEventListener("change", (v) => {
      background(v !== "active");
      if (v !== "active") hold(false);
    });
    return () => { l.remove();done.current=true };
  }, []);
  useEffect(()=>{
    if(!active)return
    watched?.(item.id)
    if (interactive)
      recordStoryView(item)
        .then(count)
        .catch(() => {});
  }, [active,item.id,interactive]);
  useEffect(() => {
    if (paused) return;
    if (ended.current) {
      finish();
      return;
    }
    if (video || !loaded) return;
    const start = Date.now();
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: Math.max(1, 5000 - elapsed.current),
      easing: (t) => t,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) finish();
    });
    return () => {
      anim.stop();
      elapsed.current += Date.now() - start;
    };
  }, [paused, loaded, video, finish, progress]);
  const watch = useCallback(
    (fraction: number) => progress.setValue(fraction),
    [progress],
  );
  const videoDone = useCallback(() => {
    ended.current = true;
    if (!paused) finish();
  }, [paused, finish]);
  async function reaction(double = false) {
    if (!interactive || pending.current) return;
    if (double) {
      heart.setValue(0);
      Animated.timing(heart, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }).start();
      if (liked) return;
    }
    pending.current = true;
    like(!liked);
    item.liked_by_me = !liked;
    item.likes_count += liked ? -1 : 1;
    try {
      await setStoryLike(item.id, !liked);
    } catch {
      item.likes_count += liked ? 1 : -1;
      item.liked_by_me = liked;
      like(liked);
      Alert.alert("Could not save like");
    } finally {
      pending.current = false;
    }
  }
  async function reply() {
    if (!interactive || sending || !draft.trim()) return;
    send(true);
    try {
      const id = await getOrCreateConversation(item.author_id);
      await sendConversationMessage(
        id,
        "fxreply:story:"+item.id+"\n"+
          draft.trim(),
      );
      type("");
      Keyboard.dismiss();
      confirm(true);
      if (onReply) {
        close();
        onReply(id);
      }
    } catch (e: any) {
      Alert.alert("Reply not sent", e.message);
    } finally {
      send(false);
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: "#101114" }}>
      {item.media_type === "text" ? (
        <View style={[StyleSheet.absoluteFill, s.text]}>
          <Text adjustsFontSizeToFit numberOfLines={14} style={s.caption}>
            {item.caption}
          </Text>
        </View>
      ) : (
        <MediaPreview
          uri={item.image}
          style={StyleSheet.absoluteFill}
          mediaType={item.media_type}
          contentFit="contain"
          playing
          muted={false}
          loop={false}
          paused={paused}
          onFirstFrame={() => ready(true)}
          onSize={video ? undefined : () => ready(true)}
          onProgress={watch}
          onPlaybackEnd={videoDone}
        />
      )}
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityLabel="Story. Hold to pause, release to resume."
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          touch.current = {
            x: e.nativeEvent.pageX,
            y: e.nativeEvent.pageY,
            t: Date.now(),
          };
          hold(true);
        }}
        onResponderTerminate={() => hold(false)}
        onResponderRelease={(e) => {
          const { x, y, t } = touch.current;
          const action = storyGesture(
            Date.now() - t,
            e.nativeEvent.pageX - x,
            e.nativeEvent.pageY - y,
            x / width,
          );
          hold(false);
          if (typing) {
            Keyboard.dismiss();
            return;
          }
          if (action === "close") close();
          else if (
            (action === "next" || action === "previous") &&
            Math.abs(e.nativeEvent.pageX - x) > 55
          )
            move(action === "next" ? 1 : -1, true);
          else if (action === "next") finish();
          else if (action === "previous") move(-1);
          else if (action === "center") {
            const now = Date.now();
            if (now - lastTap.current < 310 && interactive) {
              lastTap.current = 0;
              void reaction(true);
            } else lastTap.current = now;
          }
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            alignItems: "center",
            justifyContent: "center",
            opacity: heart.interpolate({
              inputRange: [0, 0.25, 1],
              outputRange: [0, 1, 0],
            }),
            transform: [
              {
                scale: heart.interpolate({
                  inputRange: [0, 0.3, 1],
                  outputRange: [0.5, 1.2, 0.9],
                }),
              },
            ],
          },
        ]}
      >
        <FilledIcon name="heart" size={104} color={colors.accent} />
      </Animated.View>
      <SafeAreaView pointerEvents="box-none" style={{ flex: 1 }}>
        <KeyboardDock pointerEvents="box-none" style={{ flex: 1 }}>
          <View style={{ padding: 12 }}>
            <Animated.View
              style={{ opacity: bars, flexDirection: "row", gap: 4 }}
            >
              {group.map((g, i) => (
                <View
                  key={g.id}
                  style={{
                    flex: 1,
                    height: 3,
                    backgroundColor: "#ffffff55",
                    borderRadius: 4,
                  }}
                >
                  <Animated.View
                    style={{
                      height: 3,
                      backgroundColor: "white",
                      width:
                        i < pos
                          ? "100%"
                          : i === pos
                            ? progress.interpolate({
                                inputRange: [0, 1],
                                outputRange: ["0%", "100%"],
                              })
                            : "0%",
                    }}
                  />
                </View>
              ))}
            </Animated.View>
            <View style={s.row}>
              <Pressable
                onPress={() => {
                  close();
                  if (!profile)
                    router.push({
                      pathname: "/profile/[id]",
                      params: { id: item.author_id },
                    });
                }}
                style={[s.row, { flex: 1, marginTop: 0 }]}
              >
                {item.profile_avatar_url ? (
                  <Image
                    source={{ uri: item.profile_avatar_url }}
                    style={{ width: 36, height: 36, borderRadius: 18 }}
                  />
                ) : (
                  <FilledIcon name="person-circle" size={36} color="white" />
                )}
                <Text numberOfLines={1} style={[s.label, { flexShrink: 1 }]}>
                  {item.name}
                </Text>
                {!!item.created_at && (
                  <Text style={{ color: "white" }}>
                    {formatPostTimestamp(item.created_at)}
                  </Text>
                )}
              </Pressable>
              {interactive&&<Pressable accessibilityLabel="Report story" style={{padding:10,marginRight:8}} onPress={()=>{
                close();
                router.push({pathname:"/profile/controls",params:{page:"Report a problem",targetType:"story",targetId:item.id}})
              }}><FilledIcon name="flag" color="white" size={20}/></Pressable>}
              <Pressable
                accessibilityLabel="Close story"
                onPress={close}
                hitSlop={12}
              >
                <FilledIcon name="close" color="white" size={28} />
              </Pressable>
            </View>
          </View>
          <View style={{ flex: 1 }} pointerEvents="none" />
          <View style={{ padding: 14 }}>
            {item.media_type !== "text" && !!item.caption && (
              <Text numberOfLines={4} style={s.label}>
                {item.caption}
              </Text>
            )}
            {interactive ? (
              <View style={s.row}>
                <TextInput
                  style={s.input}
                  onFocus={() => focus(true)}
                  onBlur={() => focus(false)}
                  value={draft}
                  onChangeText={type}
                  placeholder={sent ? "Reply sent" : "Reply to story"}
                  placeholderTextColor="#eee"
                  onSubmitEditing={reply}
                  editable={!sending}
                />
                <Pressable
                  accessibilityLabel={
                    draft.trim()
                      ? "Send reply"
                      : liked
                        ? "Unlike story"
                        : "Like story"
                  }
                  hitSlop={10}
                  onPress={() => (draft.trim() ? reply() : reaction())}
                >
                  <FilledIcon
                    name={
                      draft.trim() ? "send" : liked ? "heart" : "heart-outline"
                    }
                    color={draft.trim() || !liked ? "white" : colors.accent}
                    size={29}
                  />
                </Pressable>
              </View>
            ) : (
              session && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={14}
                    onPress={() => showAudience(true)}
                  >
                    <Text style={s.label}>
                      {views} {views === 1 ? "view" : "views"}
                    </Text>
                  </Pressable>
                  {audience && (
                    <Audience
                      story={item.id}
                      close={() => showAudience(false)}
                    />
                  )}
                </>
              )
            )}
          </View>
        </KeyboardDock>
      </SafeAreaView>
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 11 },
  text: {
    backgroundColor: colors.blue,
    padding: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  caption: {
    fontFamily: "JakartaBold",
    color: "white",
    fontSize: 32,
    textAlign: "center",
  },
  label: {
    textShadowColor: "#000",
    textShadowRadius: 4,
    fontFamily: "JakartaBold",
    fontSize: 16,
    color: "white",
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 17,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#fff9",
    backgroundColor: "#1119",
    color: "white",
    fontSize: 16,
  },
});
