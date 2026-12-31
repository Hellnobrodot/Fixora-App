import {ContentSkeleton} from "../../components/ContentSkeleton";
import { supabase } from "../../supabase";
import { useCallback } from "react";
import { useCachedRows } from "../../data/screenCache";
import { Image } from "../../components/DeviceImage";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { useEffect, useState } from "react";
import { Pressable } from "../../components/TouchFeedback";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { colors, radius } from "../../constants/theme";
import {
  DetailEmpty,
  DetailSection,
  ProfileDetailShell,
} from "../../components/ProfileDetailShell";
import {
  listMyTutorialProgress,
  listPublishedTutorials,
  saveTutorialProgress,
} from "../../data/fixoraRepository";

type LearningItem = {
  id: string;
  title: string;
  meta: string;
  image: string;
  durationSeconds: number;
  progress: number;
  lastPositionSeconds: number;
  completedAt: string | null;
};

export default function Learning() {
  const router = useRouter();
  const [items, setItems, cached] = useCachedRows<LearningItem>("items");
  const [loading, setLoading] = useState(!cached);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        listPublishedTutorials(),
        listMyTutorialProgress(),
        supabase.rpc("course_library"),
      ])
        .then(([tutorialRows, progressRows, library]) => {
          if (!active) return;
          const progressById = new Map(
            (progressRows as any[]).map((row) => [
              String(row.tutorial_id),
              row,
            ]),
          );
          setItems(
            (tutorialRows as any[]).flatMap((tutorial) => {
              const progress = progressById.get(String(tutorial.id));
              const percent = Math.max(
                0,
                Math.min(100, Number(progress?.progress_percent) || 0),
              );
              const paid = library.data?.paid?.includes(tutorial.id),
                saved = library.data?.saved?.includes(tutorial.id);
              if (!paid && !saved && !percent) return [];
              return [
                {
                  id: String(tutorial.id),
                  title: tutorial.title || "Tutorial",
                  meta: [
                    paid ? "Enrolled" : saved ? "Saved" : "",
                    tutorial.starts_at
                      ? new Date(tutorial.starts_at).toLocaleString()
                      : "",
                    tutorial.duration_minutes
                      ? `${tutorial.duration_minutes} min`
                      : "",
                    tutorial.difficulty || "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  image: tutorial.cover_url || "",
                  durationSeconds:
                    Math.max(0, Number(tutorial.duration_minutes) || 0) * 60,
                  progress: percent,
                  lastPositionSeconds: Math.max(
                    0,
                    Number(progress?.last_position_seconds) || 0,
                  ),
                  completedAt: progress?.completed_at || null,
                },
              ];
            }),
          );
        })
        .catch((reason) => {
          if (active)
            setError(
              reason instanceof Error
                ? reason.message
                : "Could not load your learning progress.",
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [setItems]),
  );

  const markComplete = async (item: LearningItem) => {
    if (savingId) return;
    setSavingId(item.id);
    setError("");
    try {
      const saved = await saveTutorialProgress({
        tutorial_id: item.id,
        progress_percent: 100,
        last_position_seconds: Math.max(
          item.lastPositionSeconds,
          item.durationSeconds,
        ),
        completed_at: new Date().toISOString(),
      });
      setItems((current) =>
        current.map((row) =>
          row.id === item.id
            ? {
                ...row,
                progress: Math.max(
                  0,
                  Math.min(100, Number(saved.progress_percent) || 100),
                ),
                lastPositionSeconds:
                  Number(saved.last_position_seconds) || row.durationSeconds,
                completedAt: saved.completed_at || new Date().toISOString(),
              }
            : row,
        ),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not save lesson progress.",
      );
    } finally {
      setSavingId("");
    }
  };

  return (
    <ProfileDetailShell
      title="My learning"
      eyebrow="YOUR PROGRESS"
      subtitle="Continue lessons you have started and track real completion from your account."
    >
      {loading && (
        <ContentSkeleton kind="rows" count={3}/>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!loading && !error && !items.length && (
        <View style={s.empty}>
          <DetailEmpty
            emoji="📚"
            title="No learning progress yet"
            copy="Courses you save or start and their saved progress will appear here."
          />
          <Pressable
            onPress={() => router.push("/learn" as never)}
            style={s.explore}
          >
            <Text style={s.exploreText}>Explore courses</Text>
          </Pressable>
        </View>
      )}
      {!!items.length && (
        <DetailSection title="Your library" action={`${items.length} courses`}>
          {items.map((item) => (
            <View key={item.id} style={s.course}>
              {item.image ? (
                <Image source={{ uri: item.image }} style={s.thumb} />
              ) : (
                <View style={[s.thumb, s.placeholder]}>
                  <Ionicons
                    name="school-outline"
                    size={23}
                    color={colors.blue}
                  />
                </View>
              )}
              <View style={s.courseCopy}>
                <Text
                  onPress={() =>
                    router.push(("/lesson?id=" + item.id) as never)
                  }
                  style={s.courseTitle}
                >
                  {item.title}
                </Text>
                <Text style={s.meta}>{item.meta || "Tutorial"}</Text>
                <View style={s.progressTrack}>
                  <View style={[s.progress, { width: `${item.progress}%` }]} />
                </View>
                <Text style={s.progressText}>
                  {item.progress}% complete
                  {item.completedAt ? " · Completed" : ""}
                </Text>
              </View>
              {item.progress === 0 ? (
                <Pressable
                  onPress={() =>
                    router.push(("/lesson?id=" + item.id) as never)
                  }
                >
                  <Text style={s.completeText}>Open</Text>
                </Pressable>
              ) : item.progress < 100 ? (
                <Pressable
                  disabled={Boolean(savingId)}
                  onPress={() => void markComplete(item)}
                  style={s.completeButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark ${item.title} complete`}
                >
                  <Text style={s.completeText}>
                    {savingId === item.id ? "Saving…" : "Complete"}
                  </Text>
                </Pressable>
              ) : (
                <Ionicons
                  name="checkmark-circle"
                  size={23}
                  color={colors.green}
                />
              )}
            </View>
          ))}
        </DetailSection>
      )}
    </ProfileDetailShell>
  );
}

const s = StyleSheet.create({
  course: {
    minHeight: 94,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 10,
  },
  thumb: { width: 64, height: 64, borderRadius: 14 },
  placeholder: {
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  courseCopy: { flex: 1 },
  courseTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.soft,
    marginTop: 9,
    overflow: "hidden",
  },
  progress: { height: "100%", borderRadius: 3, backgroundColor: colors.blue },
  progressText: { color: colors.muted, fontSize: 10, marginTop: 5 },
  completeButton: {
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.soft,
  },
  completeText: { color: colors.blue, fontSize: 10, fontWeight: "800" },
  empty: { alignItems: "center" },
  explore: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 15,
    backgroundColor: colors.blue,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
  },
  exploreText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  error: { color: "#D74747", fontSize: 12, marginTop: 14 },
});
