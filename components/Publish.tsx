import {Switch} from "./GlassSwitch";
import { generatedMetadata } from "../data/provenance";
import { File as LocalAsset } from "expo-file-system";
import { Buffer } from "buffer";
import { NativeModules } from "react-native";
import { Image } from "./DeviceImage";
import { Dialog as Alert } from "./Dialogs";
import { saveReels } from "./ReelSaving";
import { LiveRooms } from "./LiveRooms";
import { Places } from "./Places";
import { useState, useEffect, useRef } from "react";
import { Pressable, ScrollView } from "./TouchFeedback";
import {
  View,
  Text,
  TextInput,
  Modal,
  StyleSheet,

  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Motion, { SlideInRight, SlideInLeft } from "react-native-reanimated";
import * as Picker from "expo-image-picker";
import { KeyboardDock } from "./Composer";
import { MediaPreview } from "./MediaPreview";
import { colors } from "../constants/theme";
import { FilledIcon } from "./FilledIcon";
import { Option, titles, audiences, scopes } from "./PostOptions";
import {
  getCurrentProfile,
  createPost,
  createStory,
  uploadMediaFromUri,
  getPublicMediaUrl,
} from "../data/fixoraRepository";
import { storyMedia } from "../data/storyMedia";
export function Publish({
  close,
  refresh,
}: {
  close: () => void;
  refresh: () => void;
}) {
  const [step, set] = useState(""),
    [body, type] = useState(""),
    [files, attach] = useState<Picker.ImagePickerAsset[]>([]),
    [user, identify] = useState<any>(),
    [audience, choose] = useState("public"),
    [scope, limit] = useState("everyone"),
    [story, also] = useState(false),
    [ai, label] = useState(false),
    [delay, schedule] = useState(0),
    [busy, lock] = useState(false);
  const input = useRef<TextInput>(null);
  useEffect(() => {
    getCurrentProfile()
      .then(identify)
      .catch(() => {});
  }, []);
  const name = user?.full_name || user?.username || "Brelap member";
  const canPost = !!(body.trim() || files.length);
  function back() {
    if (busy) return;
    if (step) return set(step === "settings" ? "" : "settings");
    if (!canPost) return close();
    Alert.alert("Discard post?", undefined, [
      { text: "Keep editing" },
      { text: "Discard", onPress: close },
    ]);
  }
  const [studio, openStudio] = useState(false);
  async function pick(camera: boolean, video = false) {
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        return Alert.alert("Allow camera access to take a photo.");
      if (camera && !video && NativeModules.FixoraLiveEffects?.version >= 2)
        return openStudio(true);
      const result = camera
        ? await Picker.launchCameraAsync({
            mediaTypes: video ? ["videos"] : ["images", "videos"],
            exif: true,
            quality: 0.88,
          })
        : await Picker.launchImageLibraryAsync({
            mediaTypes: ["images", "videos"],
            allowsMultipleSelection: true,
            selectionLimit: 4 - files.length,
            exif: true,
            quality: 0.88,
          });
      if (!result.canceled)
        attach((prev) => [...prev, ...result.assets].slice(0, 4));
    } catch (e: any) {
      Alert.alert("Could not select media", e.message);
    }
  }
  async function publish() {
    if (!canPost || busy) return;
    lock(true);
    try {
      const media = files.map((f) =>
        storyMedia(f.type === "video" ? "video" : "image", f),
      );
      const urls: string[] = [];
      let generated = false;
      for (const [i, f] of files.entries()) {
        generated ||= generatedMetadata(f.exif);
        if (!generated)
          try {
            const handle = new LocalAsset(f.uri).open();
            try {
              const head = Buffer.from(handle.readBytes(65536)).toString(
                "latin1",
              );
              generated = generatedMetadata(null, head);
              if (!generated && handle.size && handle.size > 65536) {
                handle.offset = handle.size - 65536;
                generated = generatedMetadata(
                  null,
                  Buffer.from(handle.readBytes(65536)).toString("latin1"),
                );
              }
            } finally {
              handle.close();
            }
          } catch {
            /* Some system picker providers allow upload only. */
          }
        const m = media[i],
          file = await uploadMediaFromUri(
            "post-media",
            "posts/" + Date.now() + "-" + i + "." + m.extension,
            f.uri,
            m.mimeType,
          );
        urls.push(getPublicMediaUrl("post-media", file.path));
      }
      const text = (ai || generated ? "AI generated\n" : "") + body.trim();
      await createPost(text, urls, {
        visibility: audience,
        comment_scope: scope,
        ...(delay
          ? { created_at: new Date(Date.now() + delay * 60000).toISOString() }
          : {}),
      });
      if (story && audience === "public" && !delay)
        try {
          await createStory(
            urls[0] || "",
            text,
            files.length
              ? files[0].type === "video"
                ? "video"
                : "image"
              : "text",
          );
        } catch {
          Alert.alert("Post shared", "The separate story could not be posted.");
        }
      if (delay)
        Alert.alert(
          "Scheduled",
          "You can review this post in Settings under Manage posts.",
        );
      void saveReels(user?.id, files);
      close();
      refresh();
    } catch (e: any) {
      Alert.alert("Post not shared", e.message);
      lock(false);
    }
  }
  const when = delay
    ? delay === 60
      ? "In an hour"
      : "Tomorrow at this time"
    : "Now";
  return (
    <Modal
      animationType="slide"
      onRequestClose={studio ? () => openStudio(false) : back}
    >
      {studio && (
        <Studio
          close={() => openStudio(false)}
          video={() => {
            openStudio(false);
            setTimeout(() => void pick(true, true), 350);
          }}
          done={(uri: string) => {
            attach((rows) =>
              [
                ...rows,
                {
                  uri,
                  type: "image" as const,
                  mimeType: "image/jpeg",
                  width: 0,
                  height: 0,
                },
              ].slice(0, 4),
            );
            openStudio(false);
          }}
        />
      )}
      {!studio && (
        <>
          <SafeAreaView style={{ flex: 1, backgroundColor: "white" }}>
            <KeyboardDock style={{ flex: 1 }}>
              <View
                style={[
                  s.row,
                  {
                    paddingHorizontal: 16,
                    borderBottomWidth: 1,
                    borderColor: colors.line,
                    height: 62,
                  },
                ]}
              >
                <Pressable onPress={back} hitSlop={12}>
                  <FilledIcon
                    name={step ? "chevron-back" : "close"}
                    size={26}
                    color={colors.ink}
                  />
                </Pressable>
                <Text
                  numberOfLines={1}
                  style={[s.bold, { flex: 1, textAlign: "center" }]}
                >
                  {step ? "Post settings" : name}
                </Text>
                {(!step || step === "settings") && (
                  <Pressable
                    disabled={busy || !canPost}
                    style={[s.next, { opacity: canPost ? 1 : 0.38 }]}
                    onPress={() => {
                      Keyboard.dismiss();
                      if (step) void publish();
                      else set("settings");
                    }}
                  >
                    <Text style={[s.bold, { color: "white", fontSize: 15 }]}>
                      {busy
                        ? "Sharing…"
                        : !step
                          ? "Next"
                          : delay
                            ? "Schedule"
                            : "Share"}
                    </Text>
                  </Pressable>
                )}
              </View>
              <Motion.View
                key={step}
                entering={
                  step ? SlideInRight.duration(300) : SlideInLeft.duration(260)
                }
                style={{ flex: 1 }}
              >
                {!step ? (
                  <>
                    <ScrollView
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ padding: 16 }}
                    >
                      <View style={s.row}>
                        {user?.avatar_url ? (
                          <Image
                            source={{ uri: user.avatar_url }}
                            style={{ width: 54, height: 54, borderRadius: 27 }}
                          />
                        ) : (
                          <FilledIcon
                            name="person-circle"
                            color={colors.blue}
                            size={50}
                          />
                        )}
                        <Text style={s.bold}>{name}</Text>
                      </View>
                      <TextInput
                        ref={input}
                        placeholder="What's on your mind?"
                        multiline
                        value={body}
                        onChangeText={type}
                        style={{
                          fontFamily: "Jakarta",
                          fontSize: 21,
                          minHeight: 135,
                          textAlignVertical: "top",
                          marginTop: 22,
                        }}
                      />
                      {files.map((f, i) => (
                        <View key={f.uri + i} style={{ marginVertical: 5 }}>
                          <MediaPreview
                            uri={f.uri}
                            mediaType={f.type}
                            style={{
                              width: "100%",
                              aspectRatio:
                                f.width && f.height ? f.width / f.height : 1,
                            }}
                          />
                          <Pressable
                            onPress={() =>
                              attach(files.filter((_, j) => j !== i))
                            }
                            style={{
                              position: "absolute",
                              right: 10,
                              top: 10,
                              padding: 7,
                              borderRadius: 30,
                              backgroundColor: "white",
                            }}
                          >
                            <FilledIcon
                              name="close"
                              size={19}
                              color={colors.ink}
                            />
                          </Pressable>
                        </View>
                      ))}
                    </ScrollView>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ flexGrow: 0 }}
                      contentContainerStyle={[s.row, { padding: 14 }]}
                    >
                      {["Photo / video", "Camera"].map((v, i) => (
                        <Pressable
                          key={v}
                          disabled={files.length >= 4}
                          style={s.tile}
                          onPress={() => pick(i === 1)}
                        >
                          <FilledIcon
                            name={
                              i === 0
                                ? "images"
                                : i === 1
                                  ? "camera"
                                  : "location"
                            }
                            color={colors.blue}
                            size={22}
                          />
                          <Text
                            style={{ fontFamily: "JakartaSemi", fontSize: 13 }}
                          >
                            {v}
                          </Text>
                        </Pressable>
                      ))}
                      <LiveRooms composer />
                      <Places
                        title="Location"
                        select={(name) =>
                          type((prev) => prev.trimEnd() + "\n📍 " + name)
                        }
                      />
                    </ScrollView>
                    <Pressable
                      style={[
                        s.row,
                        { padding: 16, backgroundColor: colors.soft },
                      ]}
                      onPress={() => set("audience")}
                    >
                      <FilledIcon name="globe" size={19} color={colors.ink} />
                      <Text style={s.bold}>{titles[audience]}</Text>
                    </Pressable>
                  </>
                ) : (
                  <ScrollView
                    contentContainerStyle={{ padding: 14 }}
                    keyboardShouldPersistTaps="handled"
                  >
                    {step === "settings" ? (
                      <>
                        <Option
                          icon="globe"
                          label="Post audience"
                          detail={titles[audience]}
                          press={() => set("audience")}
                        />
                        <Option
                          icon="chatbubble"
                          label="Who can comment"
                          detail={titles[scope]}
                          press={() => set("comments")}
                        />
                        <Option
                          icon="time"
                          label="Scheduling options"
                          detail={when}
                          press={() => set("schedule")}
                        />
                        {!delay && audience === "public" && (
                          <View style={s.switch}>
                            <Text style={[s.bold, { flex: 1 }]}>
                              Share to story
                              {files.length > 1 ? " (first attachment)" : ""}
                            </Text>
                            <Switch value={story} onValueChange={also} />
                          </View>
                        )}
                        <View style={s.switch}>
                          <Text style={[s.bold, { flex: 1 }]}>
                            Add AI label
                          </Text>
                          <Switch value={ai} onValueChange={label} />
                        </View>
                        {!!files.length && (
                          <Text
                            style={{
                              fontSize: 15,
                              lineHeight: 22,
                              padding: 12,
                            }}
                          >
                            The audience controls visibility in Brelap. Anyone
                            with a direct media link can open that file.
                          </Text>
                        )}
                      </>
                    ) : (
                      (step === "schedule"
                        ? ["Now", "In an hour", "Tomorrow at this time"]
                        : step === "audience"
                          ? audiences
                          : scopes
                      ).map((v, i) => (
                        <Option
                          key={v}
                          icon={
                            [when, scope, audience].includes(v)
                              ? "checkmark-circle"
                              : "ellipse-outline"
                          }
                          label={titles[v] || v}
                          press={() => {
                            if (step === "schedule") schedule([0, 60, 1440][i]);
                            else if (step === "audience") choose(v);
                            else limit(v);
                            set("settings");
                          }}
                        />
                      ))
                    )}
                  </ScrollView>
                )}
              </Motion.View>
            </KeyboardDock>
          </SafeAreaView>
        </>
      )}
    </Modal>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  bold: { fontFamily: "JakartaBold", fontSize: 17, color: colors.ink },
  next: {
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.blue,
  },
  tile: {
    width: 108,
    alignItems: "center",
    justifyContent: "center",
    height: 76,
    gap: 6,
    backgroundColor: "white",
    borderRadius: 16,
    elevation: 3,
    borderColor: colors.line,
    borderWidth: 1,
  },
  switch: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    minHeight: 65,
  },
});

function Studio(
  props: React.ComponentProps<typeof import("./PostCamera").PostCamera>,
) {
  const C = require("./PostCamera").PostCamera;
  return <C {...props} />;
}
