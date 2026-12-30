import { useState, useEffect } from "react";
import { Text, View } from "react-native";
import { supabase } from "../supabase";
import { MediaPreview, isVideoMedia } from "./MediaPreview";
import { download } from "../data/chat";
import { Ionicons } from "@expo/vector-icons";
import { messagePreview } from "../data/alerts";
export function parseReply(body: string) {
  const m =
    /^fxreply:(story|post|message|comment):([a-f0-9-]{36})\n([\s\S]+)$/i.exec(
      body || "",
    );
  if (m) return { kind: m[1], id: m[2], text: m[3], caption: "" };
  const old = /^Replied to your story(?: “([^”]*)”)?(?::\s*|\n)([\s\S]*)$/.exec(
    body || "",
  );
  return old
    ? { kind: "story", id: "", caption: old[1] || "", text: old[2] }
    : null;
}
export function ReplyPreview({
  reply,
  thread,
  original,
  owner,
  stamp,
}: {
  reply: NonNullable<ReturnType<typeof parseReply>>;
  thread: string;
  original?: any;
  owner: string;
  stamp: string;
}) {
  const { kind, id, caption } = reply;
  const [source, set] = useState<{
    url?: string;
    label: string;
    type?: string;
  }>();
  useEffect(() => {
    let live = true,
      file: Awaited<ReturnType<typeof download>> | undefined;
    set(undefined);
    async function read() {
      if (kind === "message") {
        if (!original || original.deleted_at) return;
        const body = original.body || "";
        if (
          body.startsWith("fxmedia:photo:") ||
          body.startsWith("fxmedia:sticker:")
        ) {
          const path = body.split(":")[2];
          if (!path?.startsWith(thread + "/")) return;
          const f = await download(thread, path, false);
          if (!live) {
            f.delete();
            return;
          }
          file = f;
          set({
            url: f.uri,
            label: body.includes(":photo:") ? "Photo" : "Sticker",
          });
        } else set({ label: messagePreview(body) });
        return;
      }
      if (kind === "comment") {
        const { data } = await supabase
          .from("comments")
          .select("body")
          .eq("id", id)
          .eq("author_id", owner)
          .maybeSingle();
        if (live && data) set({ label: data.body });
        return;
      }
      if (kind === "post") {
        const { data } = await supabase
          .from("posts_feed")
          .select("body,media_urls")
          .eq("id", id)
          .maybeSingle();
        if (live && data)
          set({ label: data.body || "Post", url: data.media_urls?.[0] });
        return;
      }
      let q = supabase
        .from("stories")
        .select("media_url,media_type,caption")
        .eq("author_id", owner)
        .gt("expires_at", new Date().toISOString());
      if (!id && !caption) return;
      const { data } = await (
        id ? q.eq("id", id) : q.eq("caption", caption).lte("created_at", stamp)
      ).limit(2);
      if (live && data?.length === 1)
        set({
          label: data[0].caption || "Story",
          url: data[0].media_type === "text" ? "" : data[0].media_url,
          type: data[0].media_type,
        });
    }
    read().catch(() => {});
    return () => {
      live = false;
      if (file?.exists) file.delete();
    };
  }, [
    kind,
    id,
    thread,
    owner,
    caption,
    stamp,
    original?.body,
    original?.deleted_at,
  ]);
  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: "#edf3fc",
        borderRadius: 12,
        overflow: "hidden",
        borderLeftWidth: 3,
        borderLeftColor: "#1b63bb",
        minWidth: 170,
        marginBottom: 7,
      }}
    >
      {!!source?.url && (
        <View>
          <MediaPreview
            uri={source.url}
            mediaType={source.type}
            muted
            paused
            style={{ width: "100%", height: 136 }}
          />
          {isVideoMedia(source.url, source.type) && (
            <Ionicons
              style={{ position: "absolute", left: 9, bottom: 8 }}
              color="white"
              name="play-circle"
              size={26}
            />
          )}
        </View>
      )}
      <View style={{ padding: 8, gap: 3 }}>
        <Text
          style={{ fontFamily: "JakartaBold", fontSize: 12, color: "#1552a6" }}
        >
          Replied to a {kind}
        </Text>
        <Text style={{ fontSize: 13, color: "#263545" }} numberOfLines={3}>
          {source?.label || caption || "Preview unavailable"}
        </Text>
      </View>
    </View>
  );
}
