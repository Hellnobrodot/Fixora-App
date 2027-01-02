import {Image} from "./DeviceImage"
import { useEffect, useState } from "react";
import { AppState, View,  Text, ActivityIndicator } from "react-native";
import { Heart } from "lucide-react-native";
import { Composer } from "./Composer";
import { identitySource } from "./identity";
import { useAuth } from "../data/AuthContext";
import { supabase } from "../supabase";
import { syncTime, formatPostTimestamp } from "../data/time";
export function Heartbeat() {
  const { session } = useAuth();
  useEffect(() => {
    if (!session) return;
    function beat(active: boolean) {
      supabase.rpc("fixora_heartbeat", { online: active }).then(({ data }) => {
        if (data) syncTime(data);
      });
    }
    beat(AppState.currentState === "active");
    const id = setInterval(() => {
      if (AppState.currentState === "active") beat(true);
    }, 25000);
    const sub = AppState.addEventListener("change", (s) =>
      beat(s === "active"),
    );
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [session?.user.id]);
  return null;
}
export function Presence({ peer }: { peer: string }) {
  const [p, set] = useState<{ online: boolean; seen: string } | null>(null);
  useEffect(() => {
    let live = true;
    function read() {
      if(AppState.currentState!=="active")return;
      supabase.rpc("chat_presence", { peer }).then(({ data }) => {
        if (live) set(data);
      });
    }
    read();
    const id = setInterval(read, 10000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [peer]);
  return p ? (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={{ color: p.online ? "#10844b" : "#656974", fontSize: 11,lineHeight:15 }}>
      {p.online ? "Online" : "Last seen " + formatPostTimestamp(p.seen).replace("Just now","just now").replace(" seconds"," sec")}
    </Text>
  ) : null;
}
type Viewer = {
  id: string;
  name: string;
  avatar: string;
  liked: boolean;
  time: string;
};
export function Audience({
  story,
  close,
}: {
  story: string;
  close: () => void;
}) {
  const [rows, set] = useState<Viewer[]>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    async function read() {
      const [views, likes] = await Promise.all([
        supabase
          .from("story_views")
          .select("viewer_id,viewed_at")
          .eq("story_id", story)
          .order("viewed_at", { ascending: false })
          .throwOnError(),
        supabase
          .from("story_likes")
          .select("user_id")
          .eq("story_id", story)
          .throwOnError(),
      ]);
      const liked = new Set(likes.data.map((l) => l.user_id));
      const ids = views.data.map((v) => v.viewer_id);
      const profiles = new Map<string, any>();
      for (let i = 0; i < ids.length; i += 80) {
        const { data } = await supabase
          .from("profiles")
          .select("id,avatar_url,full_name,username")
          .in("id", ids.slice(i, i + 80))
          .throwOnError();
        data.forEach((p) => profiles.set(p.id, p));
      }
      if (live) {
        fail(false);
        set(
          views.data
            .map((v) => {
              const p = profiles.get(v.viewer_id);
              return {
                id: v.viewer_id,
                name: p?.full_name || p?.username || "Brelap member",
                avatar: p?.avatar_url,
                liked: liked.has(v.viewer_id),
                time: v.viewed_at,
              };
            })
            .sort((a, b) => Number(b.liked) - Number(a.liked)),
        );
      }
    }
    const refresh = () =>
      read().catch(() => {
        if (live) fail(true);
      });
    refresh();
    const id = setInterval(refresh, 12000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [story]);
  return (
    <Composer compact close={close}>
      <Text style={{ fontWeight: "700", fontSize: 21, marginVertical: 12 }}>
        Story viewers {rows?.length}
      </Text>
      {error ? (
        <Text>Couldn’t refresh viewers. Retrying…</Text>
      ) : !rows ? (
        <ActivityIndicator />
      ) : !rows.length ? (
        <Text>No views yet</Text>
      ) : null}
      {rows?.map((v) => (
        <View
          key={v.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingVertical: 9,
            gap: 12,
          }}
        >
          <Image
            source={identitySource(v.avatar || "")}
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: "#eee",
            }}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600", fontSize: 16 }}>{v.name}</Text>
            <Text style={{ color: "#737680" }}>
              {formatPostTimestamp(v.time)}
            </Text>
          </View>
          {v.liked && <Heart color="#ed2051" fill="#ed2051" />}
        </View>
      ))}
    </Composer>
  );
}
