import {TrustBadge} from "./TrustBadge";
import {getOrCreateConversation,sendConversationMessage} from "../data/fixoraRepository";import {BottomSheetTextInput} from "@gorhom/bottom-sheet";
import {ScrollView as FullRail} from "react-native";
import {read,save as saveSnapshot,currentAccount} from "../data/device"
import {Image} from "./DeviceImage"
import {Dialog as Alert} from "./Dialogs"
import {RelativeTime} from "./RelativeTime"
import {identitySource} from "./identity"
import { busy, persist } from "./writes";
import { Insights } from "./Insights";
import { PostOptions } from "./PostOptions";
import { mediaRatio, pageHeight } from "./mediaSize";
import { useWindowDimensions } from "react-native";
import { Composer } from "./Composer";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import Motion, { FadeInUp } from "react-native-reanimated";
import {
  Heart,
  MessageCircle,
  Repeat2,
  Bookmark,
  Share as ShareIcon,
} from "lucide-react-native";
import Svg, { Rect } from "react-native-svg";
import { FilledIcon as Ionicons } from "./FilledIcon";
import { Pressable, ScrollView } from "./TouchFeedback";
import {
  Share,

  Animated,
  Easing,

  Text,
  TextInput,
  View,
  StyleSheet,
  Modal,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  StatusBar,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams,useRouter } from "expo-router";
import { useAuth } from "../data/AuthContext";
import { colors, radius } from "../constants/theme";
import {
  addComment,
  getPostCommentCount,
  getPostInteractionState,
  listComments,
  setPostLike,
  setPostRepost,
  toggleSavedPost,
} from "../data/fixoraRepository";
import { isVideoMedia, MediaPreview } from "./MediaPreview";
import { CarouselIndicator } from "./CarouselIndicator";

const changes = new Set<(id: string) => void>();
const bubbleLayout = [
  { left: 24, drift: -28, rise: 88, rotate: "-18deg" },
  { left: 52, drift: 18, rise: 104, rotate: "14deg" },
  { left: 82, drift: 34, rise: 76, rotate: "25deg" },
  { left: 12, drift: -12, rise: 116, rotate: "-30deg" },
  { left: 68, drift: -22, rise: 94, rotate: "-8deg" },
];

export type PostCardViewerMedia = {
  uri: string;
  isVideo: boolean;
  active: boolean;
  muted: boolean;
  setMuted: (v: boolean) => void;
  mediaIndex: number;
  onClose: () => void;
};

export function PostCard({
  postId,
  onRemove,
  onEdit,
  gutter = 0,
  authorId,
  authorImage,
  commenterAvatar = "",
  verified = false,
  editedAt, createdAt,
  name,
  handle,
  text,
  image,
  images,
  likes = "0",
  comments = "0",
  reposts = "0",
  views,
  delay = 0,
  initialComments = [],
  initialLiked = false,
  initialReposted = false,
  initialSaved = false,
  authorPressDisabled = false,
  onMediaOpen,
  onPostLayout,
  mediaPlaybackActive = false,
  pausePreviewPlayback = false,
  viewerMedia = null,
}: {
  postId?: string;
  onRemove?: () => void;
  onEdit?: (body: string) => void;
  gutter?: number;
  authorId?: string;
  authorImage?: string;
  commenterAvatar?: string;
  verified?: boolean;
  editedAt?:string; createdAt?: string;
  name: string;
  handle: string;
  text: string;
  image: string;
  images?: string[];
  likes?: string;
  comments?: string;
  reposts?: string;
  views?: number | string;
  delay?: number;
  initialComments?: Array<string | any>;
  initialLiked?: boolean;
  initialReposted?: boolean;
  initialSaved?: boolean;
  authorPressDisabled?: boolean;
  onMediaOpen?: (index: number) => void;
  onPostLayout?: (postId: string, y: number, height: number) => void;
  mediaPlaybackActive?: boolean;
  pausePreviewPlayback?: boolean;
  viewerMedia?: PostCardViewerMedia | null;
}) {
  const router = useRouter();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const entry = useRef(new Animated.Value(0)).current;
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const listener = (id: string) => {
      if (id === postId) setRefresh((n) => n + 1);
    };
    changes.add(listener);
    return () => {
      changes.delete(listener);
    };
  }, [postId]);
  const [liked, setLiked] = useState(initialLiked);
  const [reposted, setReposted] = useState(initialReposted);

  const [saved, setSaved] = useState(initialSaved);
  const [likeCount, setLikeCount] = useState(Number(likes) || 0);
  const [repostCount, setRepostCount] = useState(Number(reposts) || 0);
  const [commentCount, setCommentCount] = useState(Number(comments) || 0);
  const [insights, showInsights] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [previewMediaIndex, setPreviewMediaIndex] = useState(0);

  const [targetComment,target]=useState<any>(null);
  const [privateDraft,privateType]=useState(""),[privateMode,privateOpen]=useState(false),[sendingPrivate,waitPrivate]=useState(false);
  const [commentText, setCommentText] = useState("");
  const [localComments, setLocalComments] =
    useState<Array<any>>(initialComments);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentError, setCommentError] = useState("");

  const [imageHeartIndex, setImageHeartIndex] = useState<number | null>(null);
  const fullscreenMedia = viewerMedia;
  const viewerMuted = !!viewerMedia?.muted;
  const likedRef = useRef(initialLiked);
  const repostedRef = useRef(initialReposted);
  const savedRef = useRef(initialSaved);

  const likeRevision = useRef(0);
  const mediaTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewerTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardY = useRef(0);
  const mediaFrame = useRef<{ y: number; height: number } | null>(null);
  const measureMedia = (event: import("react-native").LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    mediaFrame.current = { y, height };
    if (postId) onPostLayout?.(postId, cardY.current + y, height);
  };
  const imageUris = [
    ...new Set(
      (images?.length ? images : image ? [image] : []).filter(Boolean),
    ),
  ];
  const { width: windowWidth } = useWindowDimensions();
  const [cardWidth, measureWidth] = useState(0);
  const width = cardWidth || windowWidth;
  const [ratios, resize] = useState<Record<string, number>>({});
  function measure(uri: string, w: number, h: number) {
    const ratio = mediaRatio(w, h);
    if (ratio)
      resize((old) => (old[uri] === ratio ? old : { ...old, [uri]: ratio }));
  }
  const current = imageUris[previewMediaIndex] || imageUris[0] || "";
  const mediaHeight = pageHeight(width, ratios[current], isVideoMedia(current));
  const [previewComment, preview] = useState<any>();
  const [removed, hide] = useState(false),
    [edited, edit] = useState<string>(),
    [expanded, more] = useState(false);
  const caption = edited ?? text;
  const viewerCarouselUris = fullscreenMedia
    ? imageUris.filter((uri) => isVideoMedia(uri) === fullscreenMedia.isVideo)
    : [];
  const [viewerPage,swipeViewer]=useState<number>();const viewerCarouselIndex = viewerPage??Math.max(
    0,
    viewerCarouselUris.indexOf(fullscreenMedia?.uri || ""),
  );
  const replyInput = useRef<TextInput>(null);
  useEffect(
    () => () => {
      if (mediaTapTimer.current) clearTimeout(mediaTapTimer.current);
      if (viewerTapTimer.current) clearTimeout(viewerTapTimer.current);
    },
    [],
  );
  const likeScale = useRef(new Animated.Value(1)).current;
  const imageHeart = useRef(new Animated.Value(0)).current;
  const repostScale = useRef(new Animated.Value(1)).current;
  const commentScale = useRef(new Animated.Value(1)).current;
  const bubbleValues = useRef(
    bubbleLayout.map(() => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    let active = true;
    const revisionAtStart = likeRevision.current;
    if (postId) {
      getPostInteractionState(postId)
        .then((state) => {
          if (
            !active ||
            busy(postId) ||
            likeRevision.current !== revisionAtStart
          )
            return;
          setLikeCount(state.likes);
          setRepostCount(state.reposts);
          setCommentCount(state.comments);
          preview(state.preview);
          likedRef.current = state.liked;
          setLiked(state.liked);
          repostedRef.current = state.reposted;
          setReposted(state.reposted);
          savedRef.current = state.saved;
          setSaved(state.saved);
        })
        .catch((error) =>
          console.warn(
            "Post interaction state unavailable:",
            error instanceof Error ? error.message : error,
          ),
        );
    }
    return () => {
      active = false;
    };
  }, [postId, refresh]);

  const refreshComments = async () => {
    if (!postId) return;
    const uid=currentAccount(),key="comments:"+postId
    const cached=read<any[]>(key)
    if(cached)setLocalComments(cached)
    setCommentsLoading(!cached);
    setCommentError("");
    try {
      const [rows, count] = await Promise.all([
        listComments(postId),
        getPostCommentCount(postId),
      ]);
      saveSnapshot(key,rows,uid);setLocalComments(rows as any[]);
      setCommentCount(count);
    } catch (error) {
      setCommentError(
        error instanceof Error ? error.message : "Could not load comments.",
      );
    } finally {
      setCommentsLoading(false);
    }
  };

  const animateImageHeart = (index: number) => {
    setImageHeartIndex(index);
    imageHeart.stopAnimation();
    imageHeart.setValue(0);
    Animated.sequence([
      Animated.timing(imageHeart, {
        toValue: 0.65,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(420),
      Animated.timing(imageHeart, {
        toValue: 1,
        duration: 380,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() =>
      setImageHeartIndex((current) => (current === index ? null : current)),
    );
  };

  const toggleLike = (imageIndex?: number) => {
    if (!postId) return;
    const previous = likedRef.current;
    const next = !previous;
    const revision = ++likeRevision.current;

    likedRef.current = next;
    setLiked(next);
    setLikeCount((count) => Math.max(0, count + (next ? 1 : -1)));
    if (next) {
      if (imageIndex !== undefined) animateImageHeart(imageIndex);
      else {
        Animated.sequence([
          Animated.timing(likeScale, {
            toValue: 1.3,
            duration: 110,
            useNativeDriver: true,
          }),
          Animated.spring(likeScale, {
            toValue: 1,
            friction: 4,
            tension: 150,
            useNativeDriver: true,
          }),
        ]).start();
        bubbleValues.forEach((value, index) => {
          value.setValue(0);
          Animated.timing(value, {
            toValue: 1,
            duration: 860,
            delay: index * 65,
            useNativeDriver: true,
          }).start();
        });
      }
    }
    void persist("like" + postId, () => setPostLike(postId, next))
      .catch((error) => {
        if (likeRevision.current === revision) {
          likedRef.current = previous;
          setLiked(previous);
          setLikeCount((count) => Math.max(0, count + (previous ? 1 : -1)));
        }
        Alert.alert(
          "Like not saved",
          error instanceof Error ? error.message : "Please try again.",
        );
      })
      .finally(() => {
        if (!busy(postId)) changes.forEach((fn) => fn(postId));
      });
  };
  const handleMediaTap = (index: number) => {
    const uri = imageUris[index];
    if (!uri) return;
    if (mediaTapTimer.current) {
      clearTimeout(mediaTapTimer.current);
      mediaTapTimer.current = null;
      if (!likedRef.current) toggleLike(index);
      else animateImageHeart(index);
      return;
    }
    mediaTapTimer.current = setTimeout(() => {
      mediaTapTimer.current = null;
      if (onMediaOpen) onMediaOpen(index);
    }, 240);
  };
  const imageHeartOverlay = (index: number) => (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.imageHeartOverlay,
        {
          opacity:
            imageHeartIndex === index
              ? imageHeart.interpolate({
                  inputRange: [0, 0.1, 0.65, 1],
                  outputRange: [0, 1, 1, 0],
                })
              : 0,
          transform: [
            {
              scale: imageHeart.interpolate({
                inputRange: [0, 0.28, 0.65, 1],
                outputRange: [0.35, 1.2, 1, 0.92],
              }),
            },
          ],
        },
      ]}
    >
      <Ionicons name="heart" size={88} color={colors.accent} />
    </Animated.View>
  );
  const handleFullscreenMediaTap = () => {
    const mediaIndex = viewerMedia?.mediaIndex ?? 0;
    if (viewerTapTimer.current) {
      clearTimeout(viewerTapTimer.current);
      viewerTapTimer.current = null;
      if (!likedRef.current) toggleLike(mediaIndex);
      else animateImageHeart(mediaIndex);
      return;
    }
    viewerTapTimer.current = setTimeout(() => {
      viewerTapTimer.current = null;
    }, 240);
  };

  const linked=useLocalSearchParams<{comment?:string;post?:string}>()
  useEffect(()=>{
    if(linked.comment&&postId===linked.post&&!viewerMedia){setCommentsOpen(true);void refreshComments()}
  },[linked.comment,linked.post,postId])
  const toggleComments = () => {
    setCommentsOpen((value) => {
      const next = !value;
      if (next) void refreshComments();
      return next;
    });
    Animated.sequence([
      Animated.timing(commentScale, {
        toValue: 1.16,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(commentScale, {
        toValue: 1,
        friction: 5,
        tension: 140,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const toggleRepost = async () => {
    const rev = ++likeRevision.current;
    const previous = repostedRef.current;
    const previousCount = repostCount;
    const next = !previous;

    repostedRef.current = next;
    setReposted(next);
    setRepostCount((count) => Math.max(0, count + (next ? 1 : -1)));
    Animated.sequence([
      Animated.timing(repostScale, {
        toValue: 1.22,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.spring(repostScale, {
        toValue: 1,
        friction: 5,
        tension: 130,
        useNativeDriver: true,
      }),
    ]).start();
    try {
      if (postId)
        await persist("share" + postId, () => setPostRepost(postId, next));
    } catch (error) {
      if (rev !== likeRevision.current) return;
      repostedRef.current = previous;
      setReposted(previous);
      setRepostCount(previousCount);
      Alert.alert(
        "Repost not saved",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      if (postId && !busy(postId)) changes.forEach((fn) => fn(postId));
    }
  };

  useEffect(() => {
    Animated.timing(entry, {
      toValue: 1,
      duration: 220,
      delay: Math.min(delay, 120),
      useNativeDriver: true,
    }).start();
  }, [delay, entry]);

  const submitComment = async () => {
    const value = commentText.trim();
    if (!value || !postId) return;
    try {
      await addComment(postId, value, replyingTo || undefined);
      setReplyingTo(null);
      setCommentText("");
      await refreshComments();
    } catch (error) {
      Alert.alert(
        "Comment not posted",
        (error as any)?.code === "42501"
          ? "The author has limited who can comment."
          : error instanceof Error
            ? error.message
            : "Please try again.",
      );
    }
  };
  const toggleSaved = async () => {
    const rev = ++likeRevision.current;
    const previous = savedRef.current;
    const next = !previous;
    savedRef.current = next;
    setSaved(next);
    if (!postId) return;

    try {
      await persist("save" + postId, () => toggleSavedPost(postId, next));
    } catch (error) {
      if (rev !== likeRevision.current) return;
      savedRef.current = previous;
      setSaved(previous);
      Alert.alert(
        "Saved post not updated",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      if (!busy(postId)) changes.forEach((fn) => fn(postId));
    }
  };
  const closeFullscreenMedia = () => {
    viewerMedia?.onClose();
  };
  const openProfile = () => {
    if (authorPressDisabled) return;
    if (session?.user.id && authorId === session.user.id) {
      router.push("/profile/me" as never);
      return;
    }
    const id =
      authorId ||
      (handle || name)
        .replace(/^@/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "");
    router.push({ pathname: "/profile/[id]", params: { id } } as never);
  };

  const topLevelComments = localComments.filter(
    (comment) =>
      !comment || typeof comment === "string" || !comment.parent_comment_id,
  );
  const commentBody = (comment: any) =>
    typeof comment === "string" ? comment : String(comment?.body || "");
  const commentAuthor = (comment: any) =>
    comment?.author?.full_name || comment?.author?.username || "Brelap member";
  const latest =
    topLevelComments[topLevelComments.length - 1] || previewComment;
  const renderActionBar = (inViewer = false) => {
    const inactiveColor = inViewer ? "#fff" : colors.muted;
    const countStyle = inViewer ? styles.viewerCount : styles.count;
    return (
      <View style={[styles.actions, inViewer && styles.viewerActions]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={liked ? "Unlike post" : "Like post"}
          onPress={() => toggleLike()}
          hitSlop={8}
          style={styles.action}
        >
          <Animated.View style={{ transform: [{ scale: likeScale }] }}>
            <Heart
              size={21}
              strokeWidth={1.55}
              fill={liked ? "#ed1744" : "none"}
              color={liked ? "#ed1744" : inactiveColor}
            />
          </Animated.View>
          <Text style={liked ? styles.activeText : countStyle}>
            {likeCount}
          </Text>
        </Pressable>
        <Pressable
          onPress={toggleComments}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={commentsOpen ? "Hide comments" : "View comments"}
          style={[styles.action, commentsOpen && styles.commentAction]}
        >
          <Animated.View style={{ transform: [{ scale: commentScale }] }}>
            <MessageCircle
              size={21}
              strokeWidth={1.55}
              fill="none"
              color={commentsOpen ? colors.blue : inactiveColor}
            />
          </Animated.View>
          <Text style={commentsOpen ? styles.commentText : countStyle}>
            {commentCount}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => void toggleRepost()}

          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={reposted ? "Remove reshare" : "Reshare post"}
          style={[styles.action, styles.repostButton]}
        >
          <Animated.View style={{ transform: [{ scale: repostScale }] }}>
            <Repeat2
              size={21}
              strokeWidth={1.55}
              fill="none"
              color={reposted ? colors.green : inactiveColor}
            />
          </Animated.View>
          <Text style={reposted ? styles.repostText : countStyle}>
            {repostCount}
          </Text>
        </Pressable>
        <Pressable
          style={styles.action}
          accessibilityRole="button"
          hitSlop={8}
          accessibilityLabel="Post insights"
          onPress={() => showInsights(true)}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" pointerEvents="none">
            {[7, 13, 10, 18].map((h, i) => (
              <Rect
                key={i}
                x={3 + 5.2 * i}
                y={21 - h}
                width={2.35}
                height={h}
                rx={0.85}
                fill={inactiveColor}
              />
            ))}
          </Svg>
        </Pressable>
        <Pressable
          onPress={() => void toggleSaved()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={saved ? "Remove saved post" : "Save post"}
          style={styles.action}
        >
          <Bookmark
            size={21}
            strokeWidth={1.55}
            fill={saved ? colors.blue : "none"}
            color={saved ? colors.blue : inactiveColor}
          />
        </Pressable>
        <Pressable
          hitSlop={8}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel="Share post"
          onPress={() => {
            if (postId)
              void Share.share({
                message: "fixora-standalone://community?post=" + postId,
              }).catch(() => Alert.alert("Unable to share post"));
          }}
        >
          <ShareIcon
            size={21}
            strokeWidth={1.55}
            fill="none"
            color={inactiveColor}
          />
        </Pressable>
      </View>
    );
  };
  const renderComment = (comment: any, index: number, isReply = false) => (
    <View
      key={comment?.id || `${isReply ? "reply" : "comment"}-${index}`}
      style={[styles.commentEntry, isReply && styles.replyEntry]}
    >
      {comment?.author?.avatar_url ? (
        <Image
          source={identitySource(comment.author.avatar_url)}
          style={styles.commentAvatar}
        />
      ) : (
        <View style={styles.commentAvatar}>
          <Ionicons name="person" size={15} color={colors.muted} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={[styles.commentBubble,linked.comment&&comment?.id===linked.comment?{backgroundColor:"#deecff"}:null]}>
          <Text style={styles.commentAuthor}>{commentAuthor(comment)}</Text>
          <Text style={styles.commentCopy}>{commentBody(comment)}</Text>
        </View>
        <Text style={styles.commentMeta}>
          {comment?.created_at
            ? <RelativeTime value={comment.created_at}/>
            : ""}{" "}
          ·{" "}
          <Text
            onPress={() => {
              if (comment?.id) {
                setReplyingTo(String(comment.parent_comment_id || comment.id));
                replyInput.current?.focus();
              }
            }}
          >
            Reply
          </Text>
          {comment?.id&&session&&comment.author_id!==session.user.id&&<Text onPress={()=>{setCommentsOpen(false);router.push({pathname:"/profile/controls",params:{page:"Report a problem",targetType:"comment",targetId:String(comment.id)}})}}> · Report</Text>}
          {comment?.author_id&&session&&comment.author_id!==session.user.id&&<Text onPress={()=>{target(comment);setCommentsOpen(false);privateOpen(true)}}> · Reply privately</Text>}
        </Text>
      </View>
    </View>
  );

  if (removed) return null;
  return (
    <>
      {!viewerMedia ? (
        <Animated.View
          onLayout={(event) => {
            measureWidth(event.nativeEvent.layout.width);
            if (postId) {
              const { y, height } = event.nativeEvent.layout;
              cardY.current = y;
              const m = mediaFrame.current;
              onPostLayout?.(postId, y + (m?.y ?? 0), m?.height ?? height);
            }
          }}
          style={[styles.card, { opacity: entry, marginHorizontal: -gutter }]}
        >
          <View pointerEvents="none" style={styles.bubbles}>
            {bubbleValues.map((value, index) => {
              const bubble = bubbleLayout[index];
              return (
                <Animated.Text
                  key={index}
                  style={[
                    styles.bubble,
                    {
                      left: bubble.left,
                      transform: [
                        {
                          translateX: value.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, bubble.drift],
                          }),
                        },
                        {
                          translateY: value.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0, -bubble.rise],
                          }),
                        },
                        {
                          scale: value.interpolate({
                            inputRange: [0, 0.22, 1],
                            outputRange: [0.25, 1.1, 0.72],
                          }),
                        },
                        { rotate: bubble.rotate },
                      ],
                      opacity: value.interpolate({
                        inputRange: [0, 0.24, 0.76, 1],
                        outputRange: [0, 1, 0.82, 0],
                      }),
                    },
                  ]}
                >
                  ♥
                </Animated.Text>
              );
            })}
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 16,
              marginBottom: 10,
            }}
          >
            <Pressable
              onPress={openProfile}
              accessibilityRole="button"
              accessibilityLabel={"View " + name + " profile"}
              style={[styles.head, { flex: 1 }]}
            >
              {authorImage ? (
                <Image source={identitySource(authorImage)} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Ionicons name="person" size={18} color={colors.muted} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{name}</Text>
                  {verified && (
                    <TrustBadge id={authorId}/>
                  )}
                </View>
                <Text style={styles.handle}>
                  {handle}
                  <RelativeTime value={createdAt} prefix=" · "/>{(editedAt||edited!==undefined)&&<Text style={{color:"#81909f",fontSize:11}}> · Edited</Text>}
                </Text>
              </View>
            </Pressable>
            {postId && (
              <PostOptions
                id={postId}
                owner={!!session && session.user.id === authorId}
                saved={saved}
                save={toggleSaved}
                edit={(body) => {
                  edit(body);
                  onEdit?.(body);
                }}
                hide={() => {
                  hide(true);
                  if (postId) onPostLayout?.(postId, 0, 0);
                  onRemove?.();
                }}
              />
            )}
          </View>
          {postId&&session?.user.id===authorId&&authorId&&<Pressable onPress={()=>router.push(("/boost?id="+postId) as never)}><Text style={{color:colors.blue,fontFamily:"JakartaBold",padding:10}}>Promote</Text></Pressable>}
          {!!caption?.trim() && (
            <Pressable
              disabled={caption.length <= 155}
              onPress={() => more(!expanded)}
            >
              <Text style={styles.text}>
                {!expanded && caption.length > 155
                  ? caption.slice(0, 155) + "… "
                  : caption}
                {!expanded && caption.length > 155 && (
                  <Text style={{ color: colors.muted }}>more</Text>
                )}
              </Text>
            </Pressable>
          )}
          {imageUris.length === 1 ? (
            <Pressable quiet
              onLayout={measureMedia}
              onPress={() => handleMediaTap(0)}
              accessibilityRole="button"
              accessibilityLabel={
                isVideoMedia(imageUris[0])
                  ? "Open video full screen"
                  : "Open photo full screen"
              }
              accessibilityHint="Double tap to like"
              testID="post-media-open-0"
              style={[styles.postImageTap, { height: mediaHeight }]}
            >
              <MediaPreview
                uri={imageUris[0]}
                style={styles.postImage}
                onSize={(w, h) => measure(imageUris[0], w, h)}
                muted={false}
                playing={
                  mediaPlaybackActive &&
                  !pausePreviewPlayback &&
                  !fullscreenMedia &&
                  !commentsOpen &&
                  !insights
                }
                contentFit="cover"
              />
              {imageHeartOverlay(0)}
            </Pressable>
          ) : imageUris.length > 1 ? (
            <ScrollView
              onLayout={measureMedia}
              horizontal
              pagingEnabled
              style={{ height: mediaHeight }}
              nestedScrollEnabled directionalLockEnabled
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.postImageRow}
              onScrollEndDrag={(event) =>
                setPreviewMediaIndex(
                  Math.max(
                    0,
                    Math.round(event.nativeEvent.contentOffset.x / width),
                  ),
                )
              }
              onMomentumScrollEnd={(event) =>
                setPreviewMediaIndex(
                  Math.max(
                    0,
                    Math.round(event.nativeEvent.contentOffset.x / width),
                  ),
                )
              }
            >
              {imageUris.map((uri, index) => (
                <Pressable quiet
                  key={uri + "-" + index}
                  onPress={() => handleMediaTap(index)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isVideoMedia(uri)
                      ? "Open video full screen"
                      : "Open photo full screen"
                  }
                  accessibilityHint="Double tap to like"
                  testID={"post-media-open-" + index}
                  style={[
                    styles.postImageMultipleTap,
                    { width, height: mediaHeight },
                  ]}
                >
                  <MediaPreview
                    uri={uri}
                    style={styles.postImageMultiple}
                    onSize={(w, h) => measure(uri, w, h)}
                    muted={false}
                    playing={
                      mediaPlaybackActive &&
                      !pausePreviewPlayback &&
                      !fullscreenMedia &&
                      !commentsOpen &&
                      !insights &&
                      previewMediaIndex === index
                    }
                    contentFit="cover"
                  />
                  {imageHeartOverlay(index)}
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <CarouselIndicator count={imageUris.length} index={previewMediaIndex} style={{alignSelf:"center",marginTop:-36,marginBottom:6}}/>
          <View style={{ paddingHorizontal: 16 }}>
            {renderActionBar()}
            {latest && commentCount > 0 && (
              <Pressable
                onPress={toggleComments}
                style={{ flexDirection: "row", gap: 9, marginTop: 12 }}
              >
                {latest.author?.avatar_url ? (
                  <Image
                    style={{ height: 34, width: 34, borderRadius: 17 }}
                    source={identitySource(latest.author.avatar_url)}
                  />
                ) : (
                  <Ionicons
                    name="person-circle"
                    size={34}
                    color={colors.muted}
                  />
                )}
                <View
                  style={{
                    flex: 1,
                    backgroundColor: colors.soft,
                    borderRadius: 18,
                    padding: 12,
                  }}
                >
                  <Text style={{ fontFamily: "JakartaBold", fontSize: 14 }}>
                    {commentAuthor(latest)}
                  </Text>
                  <Text
                    style={{ fontSize: 15, lineHeight: 21 }}
                    numberOfLines={3}
                  >
                    {commentBody(latest)}
                  </Text>
                </View>
              </Pressable>
            )}
          </View>
        </Animated.View>
      ) : (
        <View style={styles.mediaViewerRoot}>
          <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
          <SafeAreaView
            edges={["top", "bottom"]}
            style={styles.mediaViewerSafeArea}
          >
            <View style={styles.mediaViewerHeader}>
              <View style={styles.mediaViewerIdentity}>
                {authorImage ? (
                  <Image
                    source={identitySource(authorImage)}
                    style={styles.mediaViewerAvatar}
                  />
                ) : (
                  <View
                    style={[styles.mediaViewerAvatar, styles.avatarFallback]}
                  >
                    <Ionicons name="person" size={17} color="#fff" />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.mediaViewerName} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.mediaViewerMeta} numberOfLines={1}>
                    {handle}
                    <RelativeTime value={createdAt} prefix=" · "/>{(editedAt||edited!==undefined)&&<Text style={{color:"#81909f",fontSize:11}}> · Edited</Text>}
                  </Text>
                </View>
              </View>
              {fullscreenMedia?.isVideo && (
                <Pressable
                  onPress={() => viewerMedia?.setMuted(!viewerMuted)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    viewerMuted ? "Unmute video" : "Mute video"
                  }
                  style={styles.mediaViewerSound}
                >
                  <Ionicons
                    name={viewerMuted ? "volume-mute" : "volume-high"}
                    size={22}
                    color="#fff"
                  />
                </Pressable>
              )}
              <Pressable
                onPress={closeFullscreenMedia}
                accessibilityRole="button"
                accessibilityLabel="Close full-screen media"
                testID="fullscreen-media-close"
                style={styles.mediaViewerClose}
              >
                <Ionicons name="close" size={26} color="#fff" />
              </Pressable>
            </View>
            <Motion.View
              key={fullscreenMedia?.uri}
              entering={FadeInUp.duration(185)}
              style={styles.mediaViewerMediaArea}
            >
              {fullscreenMedia?.isVideo ? (
                <MediaPreview
                  key={fullscreenMedia.uri}
                  uri={fullscreenMedia.uri}
                  style={styles.mediaViewerContent}
                  muted={viewerMuted}
                  contentFit="contain"
                  nativeControls={false}
                  loop
                  playing={viewerMedia.active}
                  paused={commentsOpen || insights}
                />
              ) : fullscreenMedia ? (
                <FullRail key={windowWidth} style={{flex:1,width:windowWidth}} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false} contentOffset={{x:windowWidth*viewerCarouselIndex,y:0}} onMomentumScrollEnd={e=>swipeViewer(Math.round(e.nativeEvent.contentOffset.x/windowWidth))}>
{viewerCarouselUris.map(uri=><Pressable key={uri} quiet onPress={handleFullscreenMediaTap} style={{width:windowWidth,height:"100%"}}><Image source={{uri}} resizeMode="contain" style={{width:"100%",height:"100%"}}/></Pressable>)}</FullRail>
              ) : null}
              {fullscreenMedia?.isVideo&&<>
                <Pressable quiet
                  collapsable={false}
                  style={StyleSheet.absoluteFillObject}
                  onPress={handleFullscreenMediaTap}
                  accessibilityRole="button"
                  accessibilityLabel="Double tap to like"
                />
              </>}
              {imageHeartOverlay(viewerMedia?.mediaIndex ?? 0)}
              <CarouselIndicator
                count={viewerCarouselUris.length}
                index={viewerCarouselIndex}
                style={styles.viewerCarouselIndicator}
              />
            </Motion.View>
            <View
              style={[
                styles.mediaViewerDetails,
                styles.mediaViewerDetailsContent,
              ]}
            >
              {!!text.trim() && (
                <ScrollView
                  nestedScrollEnabled
                  style={{ maxHeight: 88, flexGrow: 0 }}
                >
                  <Text style={styles.mediaViewerCaption}>{text}</Text>
                </ScrollView>
              )}
              {renderActionBar(true)}
            </View>
          </SafeAreaView>
        </View>
      )}
      {insights && postId && (
        <Insights
          id={postId}
          close={() => showInsights(false)}
          exitViewer={viewerMedia?.onClose}
        />
      )}
      {privateMode&&authorId&&postId&&<Composer fit close={()=>{privateType("");privateOpen(false)}}><Text style={styles.sheetTitle}>Private reply to {targetComment?commentAuthor(targetComment):name}</Text><BottomSheetTextInput value={privateDraft} onChangeText={privateType} placeholder="Write a private message" style={{padding:14,backgroundColor:"#f3f5f7",marginVertical:12,borderRadius:14}}/><Pressable disabled={!privateDraft.trim()||sendingPrivate} onPress={async()=>{waitPrivate(true);try{const id=await getOrCreateConversation(targetComment?.author_id||authorId);await sendConversationMessage(id,(targetComment?"fxreply:comment:"+targetComment.id:"fxreply:post:"+postId)+"\n"+privateDraft.trim());privateType("");privateOpen(false);router.push(("/community?conversation="+id) as never)}catch{Alert.alert("Couldn't send reply")}finally{waitPrivate(false)}}}><Text style={{padding:14,textAlign:"center",color:colors.blue}}>Send privately</Text></Pressable></Composer>}
      {commentsOpen && (
        <Composer comments close={() => setCommentsOpen(false)}>
          <View style={[styles.commentsSheet, { flex: 1 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Comments</Text>
{authorId&&postId&&session&&authorId!==session.user.id&&<Pressable onPress={()=>{target(null);setCommentsOpen(false);privateOpen(true)}}><Text style={{fontFamily:"JakartaSemi",fontSize:13,color:colors.blue}}>Reply privately</Text></Pressable>}
              <Pressable onPress={() => setCommentsOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <View style={styles.sortRow}>
              <Text style={styles.sortText}>Most relevant</Text>
              <Ionicons name="chevron-down" size={14} color={colors.muted} />
            </View>
            <BottomSheetScrollView
              style={styles.commentList}
              contentContainerStyle={styles.commentListContent}
              keyboardShouldPersistTaps="always"
            >
              {commentsLoading && (
                <Text style={styles.emptyComments}>Loading comments…</Text>
              )}
              {!!commentError && (
                <Text style={styles.commentError}>{commentError}</Text>
              )}
              {topLevelComments.length
                ? topLevelComments.map((comment, index) => (
                    <View key={comment?.id || "comment-" + index}>
                      {renderComment(comment, index)}
                      {comment?.id &&
                        localComments
                          .filter(
                            (reply) => reply.parent_comment_id === comment.id,
                          )
                          .map((reply, replyIndex) =>
                            renderComment(reply, replyIndex, true),
                          )}
                    </View>
                  ))
                : !commentsLoading && (
                    <Text style={styles.emptyComments}>
                      Be the first to comment.
                    </Text>
                  )}
            </BottomSheetScrollView>
            <View style={styles.commentComposer}>
              {commenterAvatar ? (
                <Image
                  source={{ uri: commenterAvatar }}
                  style={styles.commentCurrentAvatar}
                />
              ) : (
                <View style={styles.commentCurrentAvatar}>
                  <Ionicons name="person" size={16} color={colors.muted} />
                </View>
              )}
              <View style={styles.commentInputWrap}>
                {replyingTo && (
                  <Text style={styles.replyingLabel}>
                    Replying to a comment{" "}
                    <Text onPress={() => setReplyingTo(null)}>×</Text>
                  </Text>
                )}
                <TextInput
                  ref={replyInput}
                  value={commentText}
                  onChangeText={setCommentText}
                  onSubmitEditing={submitComment}
                  returnKeyType="send"
                  placeholder={
                    replyingTo ? "Write a reply..." : "Write a comment..."
                  }
                  placeholderTextColor={colors.muted}
                  style={styles.commentInput}
                />
              </View>
              <Pressable
                onPress={submitComment}
                hitSlop={8}
                accessibilityLabel={replyingTo ? "Post reply" : "Post comment"}
              >
                <Ionicons
                  name="send"
                  size={20}
                  color={commentText.trim() ? colors.blue : colors.line}
                />
              </Pressable>
            </View>
          </View>
        </Composer>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "relative",
    backgroundColor: "#fff",
    borderBottomWidth: 6,
    borderBottomColor: colors.line,
    paddingVertical: 13,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: {
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  nameRow: { flexDirection: "row", alignItems: "center" },
  name: { fontSize: 15, fontWeight: "700", color: colors.ink },
  handle: { fontSize: 14, color: colors.muted, marginTop: 2 },
  badge: {
    marginLeft: 5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  text: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  postImageTap: { width: "100%", overflow: "hidden" },
  postImage: { width: "100%", height: "100%" },
  postImageRow: { gap: 0 },
  postImageMultipleTap: { overflow: "hidden" },
  postImageMultiple: { width: "100%", height: "100%" },
  mediaViewerRoot: { flex: 1, backgroundColor: "#101114" },
  mediaViewerContent: { width: "100%", height: "100%" },
  mediaViewerSafeArea: { flex: 1 },
  mediaViewerHeader: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
  },
  mediaViewerIdentity: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mediaViewerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#272a31",
    alignItems: "center",
    justifyContent: "center",
  },
  mediaViewerName: { color: "#fff", fontSize: 14, fontWeight: "800" },
  mediaViewerMeta: {
    color: "rgba(255,255,255,.72)",
    fontSize: 14,
    marginTop: 2,
  },
  mediaViewerSound: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  mediaViewerClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  mediaViewerMediaArea: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  viewerCarouselIndicator: {
    position: "absolute",
    bottom: 16,
    alignSelf: "center",
  },
  mediaViewerDetails: {
    flexShrink: 0,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,.15)",
  },
  mediaViewerDetailsContent: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
  },
  mediaViewerCaption: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 3,
  },
  imageHeartOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  bubbles: {
    position: "absolute",
    left: 0,
    bottom: 36,
    width: 140,
    height: 130,
    zIndex: 2,
  },
  bubble: {
    position: "absolute",
    bottom: 0,
    color: colors.accent,
    fontSize: 18,
    fontWeight: "800",
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 12,
  },
  viewerActions: { paddingTop: 5, minHeight: 46, alignItems: "center" },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 6,
    minHeight: 42,
    justifyContent: "center",
    paddingVertical: 5,
    borderRadius: 14,
  },
  count: { color: colors.muted, fontSize: 14 },
  viewerCount: { color: "#fff", fontSize: 14 },
  commentAction: { backgroundColor: colors.soft },
  commentText: { color: colors.blue, fontSize: 14, fontWeight: "700" },
  repostButton: { backgroundColor: "transparent" },
  activeText: { color: colors.accent, fontWeight: "700", fontSize: 14 },
  repostText: { color: colors.green, fontWeight: "700", fontSize: 14 },
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,.48)",
  },
  sheetKeyboard: { flex: 1, justifyContent: "flex-end" },
  commentsSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 9,
    paddingBottom: 18,
    overflow: "hidden",
  },
  sheetHandleArea: {
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#d0d2d6",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eceef1",
  },
  sheetTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
  },
  sortText: { color: colors.muted, fontSize: 14, fontWeight: "700" },
  commentList: { flex: 1, marginHorizontal: -16 },
  commentListContent: { paddingHorizontal: 16, paddingVertical: 12 },
  commentEntry: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    marginBottom: 14,
  },
  replyEntry: { marginLeft: 34 },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  commentBubble: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    backgroundColor: "#f0f2f5",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  commentAuthor: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 2,
  },
  commentCopy: { color: colors.ink, fontSize: 14, lineHeight: 19 },
  commentMeta: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 4,
    marginLeft: 10,
  },
  commentError: {
    color: colors.accent,
    textAlign: "center",
    paddingVertical: 12,
    fontSize: 14,
  },
  emptyComments: {
    color: colors.muted,
    textAlign: "center",
    paddingTop: 30,
    fontSize: 14,
  },
  commentComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#eceef1",
  },
  commentCurrentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  commentInputWrap: { flex: 1 },
  replyingLabel: {
    color: colors.blue,
    fontSize: 10,
    fontWeight: "700",
    marginLeft: 12,
    marginBottom: 2,
  },
  commentInput: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#f0f2f5",
    paddingHorizontal: 14,
    color: colors.ink,
    fontSize: 14,
  },
});
