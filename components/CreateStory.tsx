import {Dialog as Alert} from "./Dialogs"
import {Keyboard} from "react-native";
import { useRef,useState } from "react";
import { Pressable } from "./TouchFeedback";
import {
  View,

  Text,
  TextInput,
  StyleSheet,
} from "react-native";
import * as Picker from "expo-image-picker";
import { Composer } from "./Composer";
import { MediaPreview } from "./MediaPreview";
import { FilledIcon } from "./FilledIcon";
import { colors } from "../constants/theme";
import { storyMedia } from "../data/storyMedia";
import {
  createStory,
  getPublicMediaUrl,
  uploadMediaFromUri,
} from "../data/fixoraRepository";
export function CreateStory({
  close,
  refresh,
}: {
  close: () => void;
  refresh: () => void;
}) {
  const [file, attach] = useState<Picker.ImagePickerAsset>(),
    [draft, type] = useState(""),
    [busy, lock] = useState(false),
    [text, write] = useState(false);
  async function pick(video: boolean) {
    try {
      const selected = await Picker.launchImageLibraryAsync({
        mediaTypes: video ? ["videos"] : ["images"],
        quality: 0.85,
      });
      if (!selected.canceled) attach(selected.assets[0]);
    } catch (e: any) {
      Alert.alert("Could not select media", e.message);
    }
  }
  const publishing=useRef(false);
  async function share() {
    if (busy || publishing.current || (!file && !draft.trim())) return;
    publishing.current=true;Keyboard.dismiss();lock(true);
    try {
      if (file) {
        const kind = file.type === "video" ? "video" : "image";
        const { extension, mimeType } = storyMedia(kind, file);
        const upload = await uploadMediaFromUri(
          "post-media",
          "stories/" + Date.now() + "." + extension,
          file.uri,
          mimeType,
        );
        await createStory(
          getPublicMediaUrl("post-media", upload.path),
          draft,
          kind,
        );
      } else await createStory("", draft, "text");
      close();
      requestAnimationFrame(()=>refresh());
    } catch (e: any) {
      Alert.alert("Story not published", e.message || "Please try again.");
      publishing.current=false;lock(false);
    }
  }
  return (
    <Composer fit close={close}>
      <View style={{ gap: 16, paddingBottom: 10 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text style={s.title}>Create a story</Text>
          <Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}>
            <FilledIcon name="close" color={colors.ink} size={24} />
          </Pressable>
        </View>
        {!file && !text ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {["Photo", "Video", "Text"].map((label, i) => (
              <Pressable
                key={label}
                onPress={() => (i === 2 ? write(true) : pick(i === 1))}
                style={s.option}
              >
                <FilledIcon
                  name={i === 0 ? "image" : i === 1 ? "videocam" : "text"}
                  size={28}
                  color={colors.blue}
                />
                <Text style={s.label}>{label}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <>
            {file && (
              <MediaPreview
                uri={file.uri}
                mediaType={file.type}
                contentFit="contain"
                style={{
                  width: "100%",
                  height: 240,
                  backgroundColor: colors.ink,
                  borderRadius: 16,
                }}
              />
            )}
            <TextInput
              autoFocus={text}
              multiline
              editable={!busy}
              maxLength={500}
              value={draft}
              onChangeText={type}
              style={[s.input, { minHeight: text ? 140 : 65 }]}
              placeholder={
                text ? "Write a story for your community..." : "Add a caption"
              }
            />
            <Text style={{ fontFamily: "JakartaSemi", color: colors.muted }}>
              Visible on your profile and in the feed for 24 hours.
            </Text>
            <Pressable
              disabled={busy || (!file && !draft.trim())}
              style={[
                s.submit,
                { opacity: busy || (!file && !draft.trim()) ? 0.55 : 1 },
              ]}
              onPress={share}
            >
              <Text style={[s.label, { color: "white" }]}>
                {busy ? "Publishing…" : "Share story"}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </Composer>
  );
}
const s = StyleSheet.create({
  title: { fontSize: 20, fontFamily: "JakartaBold" },
  label: { fontSize: 16, fontFamily: "JakartaBold" },
  option: {
    flex: 1,
    backgroundColor: colors.soft,
    borderRadius: 18,
    paddingVertical: 23,
    alignItems: "center",
    gap: 10,
  },
  input: {
    maxHeight: 220,
    fontFamily: "JakartaSemi",
    fontSize: 17,
    padding: 12,
    backgroundColor: colors.soft,
    borderRadius: 14,
    textAlignVertical: "top",
  },
  submit: {
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: colors.blue,
  },
});
