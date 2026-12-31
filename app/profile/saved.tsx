import {ContentSkeleton} from "../../components/ContentSkeleton";
import { MediaPreview, isVideoMedia } from "../../components/MediaPreview";
import { Image } from "../../components/DeviceImage";
import { useCachedRows } from "../../data/screenCache";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { useEffect, useState } from "react";
import { Pressable } from "../../components/TouchFeedback";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { colors, radius } from "../../constants/theme";
import {
  DetailEmpty,
  DetailSection,
  ProfileDetailShell,
} from "../../components/ProfileDetailShell";
import { listSavedPosts } from "../../data/fixoraRepository";
import { useAuth } from "../../data/AuthContext";

type SavedPost = {
  id: string;
  body?: string;
  full_name?: string;
  username?: string;
  avatar_url?: string;
  media_types?: string[];
  media_urls?: string[];
  saved_at?: string;
};

export default function Saved() {
  const router = useRouter();
  const { session } = useAuth();
  const [posts, setPosts, cached, owner] = useCachedRows<SavedPost>("Posts");
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!session) {
      setError("Sign in to view your saved posts.");
      setLoading(false);
      return () => {
        active = false;
      };
    }
    listSavedPosts()
      .then((rows) => {
        if (active) setPosts(rows as SavedPost[]);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load saved posts.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.user.id]);

  return (
    <ProfileDetailShell
      title="Saved posts"
      eyebrow="YOUR COLLECTION"
      subtitle="Posts you saved from the Brelap community."
    >
      {loading && (
        <ContentSkeleton kind="rows" count={3}/>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!loading && !error && posts.length === 0 && (
        <DetailEmpty
          emoji="🔖"
          title="Nothing saved yet"
          copy="Posts you bookmark will appear here."
        />
      )}
      {!!posts.length && (
        <DetailSection title="Saved for later" action={`${posts.length} saved`}>
          {posts.map((post) => {
            const i =
              post.media_urls?.findIndex((uri, k) =>
                isVideoMedia(uri, post.media_types?.[k]),
              ) ?? -1;
            const image = post.avatar_url;
            const author =
              post.full_name ||
              (post.username ? `@${post.username}` : "Brelap member");
            return (
              <Pressable
                key={post.id}
                onPress={() =>
                  router.push(("/community?post=" + post.id) as never)
                }
                style={({ pressed }) => [s.item, pressed && s.pressed]}
              >
                {i >= 0 ? (
                  <MediaPreview
                    uri={post.media_urls![i]}
                    mediaType="video"
                    muted
                    paused
                    style={s.image}
                  />
                ) : image ? (
                  <Image
                    source={{ uri: image }}
                    style={[s.image, { borderRadius: 36 }]}
                  />
                ) : (
                  <View style={[s.image, s.placeholder]}>
                    <Ionicons name="person" size={23} color={colors.muted} />
                  </View>
                )}
                <View style={s.copy}>
                  <View style={s.kind}>
                    <Text style={s.kindText}>{author}</Text>
                    <Ionicons name="bookmark" size={15} color={colors.accent} />
                  </View>
                  <Text style={s.title} numberOfLines={3}>
                    {post.body || (i >= 0 ? "Video" : "Post")}
                  </Text>
                  {!!post.username && (
                    <Text style={s.by}>@{post.username}</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </DetailSection>
      )}
    </ProfileDetailShell>
  );
}

const s = StyleSheet.create({
  item: {
    minHeight: 92,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 10,
  },
  image: { width: 72, height: 72, borderRadius: 15 },
  placeholder: {
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1 },
  kind: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kindText: { color: "#000", flex: 1, fontSize: 15, fontFamily: "JakartaSemi" },
  title: {
    color: colors.ink,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    marginTop: 5,
  },
  by: { color: colors.muted, fontSize: 11, marginTop: 4 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  error: { color: "#D74747", fontSize: 12, marginTop: 14 },
});
