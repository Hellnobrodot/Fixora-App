import {preferences,changePreference} from "../data/localPreferences"
import { deleteOwnPost } from "../data/postDeletion";
import { useCanEdit } from "../data/useCanEdit";
import { Dialog as Alert } from "./Dialogs";
import { useState } from "react";
import { Pressable } from "./TouchFeedback";
import {
  View,
  Text,
  Share,
  TextInput,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Composer } from "./Composer";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";
import { supabase } from "../supabase";
export const audiences = ["public", "followers", "private"],
  scopes = ["everyone", "followers", "off"];
export const titles: Record<string, string> = {
  public: "Public",
  followers: "Followers",
  private: "Only me",
  everyone: "Everyone in the audience",
  off: "Only me",
};
export function Option({
  icon,
  label,
  detail,
  press,
}: {
  icon: any;
  label: string;
  detail?: string;
  press: () => void;
}) {
  return (
    <Pressable
      onPress={press}
      style={({ pressed }) => [s.row, { opacity: pressed ? 0.56 : 1 }]}
    >
      <FilledIcon name={icon} size={23} color={colors.ink} />
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{label}</Text>
        {detail && <Text style={s.sub}>{detail}</Text>}
      </View>
    </Pressable>
  );
}
export function PostOptions({authorKey,
  replyPrivately,
  id,
  owner,
  saved,
  save,
  edit,
  hide,
}: {
  authorKey?:string; replyPrivately?: () => void;
  id: string;
  owner: boolean;
  saved: boolean;
  save: () => void;
  edit: (v: string) => void;
  hide: () => void;
}) {
  const [mode, set] = useState(""),
    [row, load] = useState<any>(),
    [body, type] = useState(""),
    [busy, lock] = useState(false);
  const editable = useCanEdit(row?.created_at);
  const router = useRouter();
  const close = () => set("");
  const video = row?.media_types?.some((t:string)=>/video/i.test(t)) || row?.media_urls?.some((u:string)=>/\.(mp4|mov|webm|m4v)(\?|$)/i.test(u));
  async function open() {
    set("menu");
    load(null);
    const { data, error } = await supabase
      .from("posts")
      .select(
        "created_at,body,visibility,comment_scope,alerts_enabled,media_urls,media_types",
      )
      .eq("id", id)
      .single();
    if (error) {
      close();
      Alert.alert("Post unavailable", error.message);
      return;
    }
    load(data);
    type(data.body);
  }
  async function update(patch: Record<string, unknown>) {
    if (busy) return;
    lock(true);
    try {
      const { error } = await supabase
        .from("posts")
        .update(patch)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
      if (patch.body !== undefined) edit(body.trim());
      if (patch.post_state) hide();
      close();
    } catch (e: any) {
      Alert.alert("Could not update post", e.message);
    } finally {
      lock(false);
    }
  }
  function move(state: string) {
    Alert.alert(
      state === "trash" ? "Move to trash?" : "Archive post?",
      "The post will leave your profile and feed. Restore it from Settings under Manage posts.",
      [
        { text: "Cancel" },
        { text: "Move", onPress: () => update({ post_state: state }) },
      ],
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Post options"
        hitSlop={10}
        onPress={open}
        style={{ padding: 8 }}
      >
        <FilledIcon name="ellipsis-horizontal" size={23} color={colors.ink} />
      </Pressable>
      {!!mode && (
        <Composer fit close={close}>
          {!row || busy ? (
            <ActivityIndicator color={colors.blue} />
          ) : mode === "delete" ? (
            <View style={s.group}>
              <Text style={s.label}>Permanently delete this post?</Text>
              <Text style={s.sub}>
                This removes the post for everyone and cannot be undone.
              </Text>
              <Option
                icon="trash"
                label="Delete post"
                press={async () => {
                  if (busy) return;
                  lock(true);
                  try {
                    await deleteOwnPost(id);
                    close();
                    hide();
                  } catch (e: any) {
                    close();
                    Alert.alert("Couldn’t delete post", e.message);
                  } finally {
                    lock(false);
                  }
                }}
              />
              <Option icon="close" label="Cancel" press={close} />
            </View>
          ) : mode === "edit" && editable ? (
            <>
              <Text style={s.label}>Edit post</Text>
              <TextInput
                autoFocus
                multiline
                style={[s.label, { paddingVertical: 20, minHeight: 120 }]}
                value={body}
                onChangeText={type}
              />
              <Option
                icon="checkmark-circle"
                label="Save changes"
                press={() => update({ body: body.trim() })}
              />
            </>
          ) : mode === "menu" ? (
            <View style={s.group}>
              <Option
                icon="bookmark"
                label={saved ? "Remove saved post" : "Save post"}
                detail={
                  saved
                    ? "Remove from your saved items"
                    : "Add to your saved items"
                }
                press={() => {
                  close();
                  save();
                }}
              />
              {owner && (
                <>
                  <Option icon="megaphone" label={video ? "Boost video" : "Boost post"}
                    press={() => {
                      close();
                      router.push({ pathname: "/boost", params: { id } } as never);
                    }}
                  />
                  <Option
                    icon="trash"
                    label="Delete post"
                    press={() => set("delete")}
                  />
                  {editable && (
                    <Option
                      icon="pencil"
                      label="Edit post"
                      press={() => set("edit")}
                    />
                  )}
                  <Option
                    icon="chatbubble"
                    label="Who can comment?"
                    detail={titles[row.comment_scope]}
                    press={() => set("comment_scope")}
                  />
                  <Option
                    icon="globe"
                    label="Edit privacy"
                    detail={titles[row.visibility]}
                    press={() => set("visibility")}
                  />
                  <Option
                    icon="archive"
                    label="Move to archive"
                    press={() => move("archive")}
                  />
                  <Option
                    icon="trash"
                    label="Move to trash"
                    press={() => move("trash")}
                  />
                  <Option
                    icon="notifications"
                    label={
                      row.alerts_enabled
                        ? "Turn off notifications for this post"
                        : "Turn on notifications for this post"
                    }
                    press={() =>
                      update({ alerts_enabled: !row.alerts_enabled })
                    }
                  />
                </>
              )}
              {!owner && (
                <>
                  {authorKey && replyPrivately && <Option label="Mute account" icon="volume-mute" press={async()=>{close();const {data}=await supabase.from("profiles").select("full_name,username").eq("id",authorKey).maybeSingle();changePreference("silenced",{...preferences().silenced,[authorKey]:data?.full_name||data?.username||"Member "+authorKey.slice(0,6)})}}/>}
                  {replyPrivately && <Option label="Reply privately" icon="chatbubble" press={()=>{close();requestAnimationFrame(replyPrivately)}}/>}
                  <Option
                    icon="eye-off"
                    label="Hide until refresh"
                    press={() => {
                      close();
                      hide();
                    }}
                  />
                  <Option
                    icon="flag"
                    label={video?"Report video":"Report post"}
                    press={() => {
                      close();
                      router.push({
                        pathname: "/profile/controls",
                        params: { page: "Report a problem", targetType:video?"video":"post", targetId:id },
                      });
                    }}
                  />
                </>
              )}
              <Option
                icon="share"
                label="Share post"
                detail="Only people in the audience can view it"
                press={() => {
                  close();
                  void Share.share({
                    message: "fixora-standalone://community?post=" + id,
                  });
                }}
              />
            </View>
          ) : (
            <>
              <Text style={s.label}>
                {mode === "visibility" ? "Post audience" : "Who can comment?"}
              </Text>
              {(mode === "visibility" ? audiences : scopes).map((k) => (
                <Option
                  key={k}
                  icon={
                    k === row[mode] ? "checkmark-circle" : "ellipse-outline"
                  }
                  label={titles[k]}
                  press={() => update({ [mode]: k })}
                />
              ))}
              {mode === "visibility" && (
                <Text style={s.sub}>
                  This controls who can see the post in Brelap. Existing direct
                  media links may still work.
                </Text>
              )}
            </>
          )}
        </Composer>
      )}
    </>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    padding: 12,
  },
  group: { backgroundColor: colors.soft, borderRadius: 18, padding: 5 },
  label: { fontFamily: "JakartaSemi", fontSize: 16, color: colors.ink },
  sub: {
    fontSize: 14,
    fontFamily: "Jakarta",
    color: colors.muted,
    marginTop: 3,
  },
});
