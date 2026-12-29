import { saveTutorialProgress } from "../data/fixoraRepository";
import { useEffect, useState } from "react";
import { Text } from "react-native";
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
        last_position_seconds: 36,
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
      const [meta, media] = await Promise.all([
        supabase
          .from("tutorials")
          .select("title,price,starts_at,description")
          .eq("id", id)
          .single(),
        supabase.rpc("academy_lesson", { lesson_id: id }),
      ]);
      if (!active) return;
      if (!meta.data || media.error) throw Error();
      if (media.data) {
        file = new File(
          Paths.cache,
          "academy-" + id + "-" + Date.now() + ".mp4",
        );
        file.create();
        file.write(Buffer.from(media.data, "base64"));
        path(file.uri);
      }
      set(meta.data);
    }
    load().catch(() => {
      if (active) warn(true);
    });
    return () => {
      active = false;
      if (file?.exists) file.delete();
    };
  }, [uid, id, attempt]);
  return (
    <Page title="Fixora Academy">
      {info ? (
        <>
          <Text style={ui.title}>{info.title}</Text>
          <Text style={ui.meta}>
            Practice session · 36 sec · Silent walkthrough
          </Text>
          {uri ? (
            <Player uri={uri} id={id} />
          ) : Date.parse(info.starts_at) > Date.now() ? (
            <Text style={ui.accent}>
              Opens {new Date(info.starts_at).toLocaleString()}
            </Text>
          ) : !uid ? (
            <Btn label="Sign in" onPress={() => router.push("/sign-in")} />
          ) : (
            <>
              <Text style={ui.title}>Locked · GH₵ {info.price}</Text>
              <Text style={ui.meta}>
                Demo course. Only test payments can unlock this video.
              </Text>
              <Paystack demo order={id} total={Number(info.price)} />
            </>
          )}
          <Text style={ui.meta}>{info.description}</Text>
        </>
      ) : (
        <Text>{error ? "Unable to load lesson." : "Checking access…"}</Text>
      )}
      {!uri && (
        <Btn light label="Refresh access" onPress={() => retry(attempt + 1)} />
      )}
    </Page>
  );
}
