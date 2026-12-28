import { read, save as saveSnapshot, currentAccount } from "../../data/device";
import { Dialog as Alert } from "../../components/Dialogs";
import { Scene } from "../../components/Scene";
import { useEffect, useState } from "react";
import { Text, View, ActivityIndicator } from "react-native";
import { ProfileDetailShell } from "../../components/ProfileDetailShell";
import { Option } from "../../components/PostOptions";
import { supabase } from "../../supabase";
import { useAuth } from "../../data/AuthContext";
export default function Manage() {
  const { session } = useAuth(),
    [rows, set] = useState<any[] | undefined>(() =>
      read<any[]>("managed-posts"),
    ),
    [error, fail] = useState("");
  useEffect(() => {
    if (!session) return fail("Sign in to manage posts");
    supabase
      .from("posts")
      .select("id,body,post_state,created_at")
      .eq("author_id", session.user.id)
      .or("post_state.neq.active,created_at.gt." + new Date().toISOString())
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) fail(error.message);
        else set(data || []);
      });
  }, [session?.user.id]);
  useEffect(() => {
    if (rows) saveSnapshot("managed-posts", rows, session?.user.id);
  }, [rows, session?.user.id]);
  async function remove(id: string) {
    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", id)
      .select("id")
      .single();
    if (error) Alert.alert("Could not delete post", error.message);
    else set((old) => old?.filter((r) => r.id !== id));
  }
  async function move(id: string, post_state: string) {
    const { error } = await supabase
      .from("posts")
      .update({
        post_state,
        ...(post_state === "active"
          ? { created_at: new Date().toISOString() }
          : {}),
      })
      .eq("id", id)
      .select("id")
      .single();
    if (error) Alert.alert("Could not update post", error.message);
    else set(rows?.filter((r) => r.id !== id));
  }
  return (
    <ProfileDetailShell
      title="Manage posts"
      eyebrow="YOUR ACTIVITY"
      subtitle="Scheduled posts appear at the chosen time. Archived and trashed posts stay hidden until you restore them."
    >
      {error && !rows ? (
        <Text>{error}</Text>
      ) : !rows ? (
        <ActivityIndicator />
      ) : !rows.length ? (
        <>
          <Scene name="manage" />
          <Text style={{ fontFamily: "JakartaSemi", fontSize: 16 }}>
            No scheduled, archived or trashed posts
          </Text>
        </>
      ) : (
        rows.map((r) => (
          <View
            key={r.id}
            style={{
              padding: 14,
              borderRadius: 16,
              backgroundColor: "#F5F5F2",
              marginBottom: 12,
            }}
          >
            <Text style={{ fontFamily: "JakartaBold", fontSize: 16 }}>
              {r.post_state === "active"
                ? new Date(r.created_at).toLocaleString()
                : r.post_state === "trash"
                  ? "Trash"
                  : "Archive"}
            </Text>
            <Text numberOfLines={3}>{r.body || "Media post"}</Text>
            <Option
              label={r.post_state === "active" ? "Publish now" : "Restore post"}
              icon="refresh"
              press={() =>
                Alert.alert(
                  "Publish now?",
                  "This will return the post to its original audience.",
                  [
                    { text: "Cancel" },
                    { text: "Publish", onPress: () => move(r.id, "active") },
                  ],
                )
              }
            />
            <Option
              label="Delete permanently"
              icon="trash"
              press={() =>
                Alert.alert("Delete post?", "This action cannot be undone.", [
                  { text: "Cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => void remove(r.id),
                  },
                ])
              }
            />
            {r.post_state === "active" && (
              <Option
                label="Cancel schedule and archive"
                icon="archive"
                press={() => move(r.id, "archive")}
              />
            )}
          </View>
        ))
      )}
    </ProfileDetailShell>
  );
}
