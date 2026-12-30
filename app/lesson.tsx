import { CardBackdrop } from "../components/CardBackdrop";
import { Cover, fee } from "../components/Academy";
import { Pressable } from "../components/TouchFeedback";
import { Ionicons } from "@expo/vector-icons";
import { saveTutorialProgress } from "../data/fixoraRepository";
import { useEffect, useState } from "react";
import { Text, View, Share } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { File, Paths } from "expo-file-system";
import { Buffer } from "buffer";
import { VideoView, useVideoPlayer } from "expo-video";
import { Page, ui, Btn } from "../components/OrderKit";
import { Paystack } from "../components/Paystack";
import { supabase } from "../supabase";
import { useAuth } from "../data/AuthContext";
function Player({ uri, id }: { uri: string; id: string }) {
  const player = useVideoPlayer(uri);
  useEffect(() => {
    let last = 0;
    player.timeUpdateEventInterval = 2;
    const sub = player.addListener("timeUpdate", ({ currentTime: t }) => {
      if (t < last + 5 || !player.duration) return;
      last = t;
      void saveTutorialProgress({
        tutorial_id: id,
        progress_percent: Math.min(99, Math.round((100 * t) / player.duration)),
        last_position_seconds: Math.floor(t),
      }).catch(() => {});
    });
    const done = player.addListener("playToEnd", () => {
      void saveTutorialProgress({
        tutorial_id: id,
        progress_percent: 100,
        last_position_seconds: Math.floor(player.duration),
        completed_at: new Date().toISOString(),
      }).catch(() => {});
    });
    return () => {
      sub.remove();
      done.remove();
    };
  }, [id, player]);
  return (
    <VideoView
      style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: "black" }}
      player={player}
      nativeControls
    />
  );
}
export default function Lesson() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    uid = useAuth().session?.user.id,
    router = useRouter();
  const [info, set] = useState<any>(),
    [uri, path] = useState(""),
    [attempt, retry] = useState(0),
    [error, warn] = useState(false);
  useEffect(() => {
    let active = true,
      file: File | undefined;
    set(null);
    path("");
    warn(false);
    async function load() {
      const [meta, media, object, enrolled] = await Promise.all([
        supabase
          .from("tutorials")
          .select(
            "id,title,price,starts_at,description,kind,cover_url,slug,author_id,duration_minutes,author:profiles!tutorials_author_id_fkey(full_name)",
          )
          .eq("id", id)
          .single(),
        supabase.rpc("academy_lesson", { lesson_id: id }),
        supabase.rpc("course_access", { course: id }),
        supabase.rpc("enrolled", { course: id }),
      ]);
      if (!active) return;
      if (!meta.data || media.error || object.error || enrolled.error)
        throw Error();
      if (media.data) {
        file = new File(
          Paths.cache,
          "academy-" + id + "-" + Date.now() + ".mp4",
        );
        file.create();
        file.write(Buffer.from(media.data, "base64"));
        path(file.uri);
      }
      if (object.data && uid) {
        const signed = await supabase.storage
          .from("academy-media")
          .createSignedUrl(object.data, 3600);
        if (!active) return;
        if (!signed.data) throw Error();
        path(signed.data.signedUrl);
      }
      set({ ...meta.data, enrolled: enrolled.data });
    }
    load().catch(() => {
      if (active) warn(true);
    });
    return () => {
      active = false;
      if (file?.exists) file.delete();
    };
  }, [uid, id, attempt]);
  const [saved, bookmark] = useState(false);
  useEffect(() => {
    if (uid)
      supabase
        .rpc("course_library")
        .then(({ data }) => bookmark(!!data?.saved?.includes(id)));
  }, [uid, id]);
  const [checkout, enroll] = useState(false),
    [play, start] = useState(false);
  const demo = info?.slug?.startsWith("academy-demo-"),
    scheduled = Date.parse(info?.starts_at) > Date.now(),
    own = !!uid && info?.author_id === uid;
  return (
    <Page title={info?.kind === "Class" ? "Class details" : "Course details"}>
      {info ? (
        <>
          {uri && play ? (
            <Player uri={uri} id={id} />
          ) : (
            <Pressable disabled={!uri} onPress={() => start(true)}>
              <Cover item={info} />
              {!!uri && (
                <View
                  style={{
                    position: "absolute",
                    alignSelf: "center",
                    top: "37%",
                    backgroundColor: "white",
                    borderRadius: 36,
                    padding: 17,
                  }}
                >
                  <Ionicons name="play" size={25} />
                </View>
              )}
            </Pressable>
          )}
          <View style={[ui.card, { gap: 14, padding: 19, borderRadius: 24 }]}><CardBackdrop radius={20} pattern="glass" strength={0.29} />
            <View style={ui.row}>
              <Pressable
                accessibilityLabel={
                  saved ? "Remove from My learning" : "Save to My learning"
                }
                onPress={async () => {
                  if (!uid) return router.push("/sign-in");
                  bookmark(!saved);
                  const { data, error } = await supabase.rpc("course_library", {
                    toggle_id: id,
                  });
                  bookmark(error ? saved : !!data.saved?.includes(id));
                }}
              >
                <Ionicons
                  name={saved ? "heart" : "heart-outline"}
                  size={24}
                  color={saved ? "#dc2943" : "black"}
                />
              </Pressable>
              <Text
                style={{
                  fontFamily: "JakartaSemi",
                  fontSize: 12,
                  backgroundColor: "#deebff",
                  color: "#104aaf",
                  padding: 8,
                  borderRadius: 18,
                }}
              >
                {info.kind === "Class" ? "Recorded class" : "Self-paced course"}
              </Text>
              <Text style={ui.meta}>
                {demo ? "36 sec · Demo" : info.duration_minutes + " min"}
              </Text>
            </View>
            <Text style={[ui.title, { fontSize: 22 }]}>{info.title}</Text>
            <Text style={ui.meta}>
              {info.author?.full_name || "Fixora Academy"}
            </Text>
            {!!info.starts_at && (
              <Text style={ui.accent}>
                {scheduled ? "Opens" : "Released"}{" "}
                {new Date(info.starts_at).toLocaleString()}
              </Text>
            )}
            <Text style={ui.accent}>
              About this {info.kind === "Class" ? "class" : "course"}
            </Text>
            <Text style={{ fontFamily: "Jakarta", lineHeight: 21 }}>
              {info.description}
            </Text>
            <View style={ui.row}>
              <Text style={[ui.meta, { flex: 1 }]}>Total price</Text>
              <Text style={ui.title}>{fee(info)}</Text>
            </View>
            {own && !demo && (
              <Btn
                light
                label="Boost listing"
                onPress={() => router.push(("/boost?id=" + id) as never)}
              />
            )}
            {uri ? (
              <Btn
                label={play ? "Hide player" : "Start learning"}
                onPress={() => start(!play)}
              />
            ) : !uid ? (
              <Btn
                label="Sign in to enroll"
                onPress={() => router.push("/sign-in")}
              />
            ) : scheduled && (info.enrolled || !+info.price || demo) ? (
              <Text style={ui.accent}>
                {info.enrolled ? "Enrolled · " : ""}Available at the scheduled
                time
              </Text>
            ) : checkout ? (
              <>
                <Text style={ui.meta}>
                  {demo
                    ? "Practice lesson · Test checkout only"
                    : "Payment unlocks access for your account. Scheduled classes open at the time shown."}
                </Text>
                <Paystack
                  caption="Enrollment"
                  demo={demo}
                  order={id}
                  total={Number(info.price)}
                  onPaid={() => retry((n) => n + 1)}
                />
              </>
            ) : (
              <Btn label="Enroll Now" onPress={() => enroll(true)} />
            )}
          </View>
        </>
      ) : (
        <Text>{error ? "Unable to load course." : "Checking access…"}</Text>
      )}
      {!uri && (
        <Btn light label="Refresh access" onPress={() => retry(attempt + 1)} />
      )}
    </Page>
  );
}
