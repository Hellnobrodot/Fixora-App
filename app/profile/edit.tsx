import {Image} from "../../components/DeviceImage"
import {Dialog as Alert} from "../../components/Dialogs"
import { ProfilePhotoPreview } from "../../components/ProfilePhotoPreview";
import {defaultsUrl, identitySource} from "../../components/identity"
import {Places} from "../../components/Places"
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView } from "../../components/TouchFeedback";
import {
  ActivityIndicator,


  KeyboardAvoidingView,
  Platform,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { colors } from "../../constants/theme";
import {
  getProfile,
  loadProfileFromSupabase,
  ProfileData,
  updateProfile,
} from "../../data/profileStore";
import { useAuth } from "../../data/AuthContext";
import {
  getPublicMediaUrl,
  uploadMediaFromUri,
} from "../../data/fixoraRepository";

export default function EditProfile() {
  const router = useRouter();
  const { session } = useAuth();
  const saved = getProfile();
  const [draft, setDraft] = useState<ProfileData>({ ...saved });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!saved.name);
  const [error, setError] = useState("");
  const setField = (field: keyof ProfileData, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));
  useEffect(() => {
    if (!session) {
      setLoading(false);
      setError("Sign in to edit your profile.");
      return;
    }
    let mounted = true;
    loadProfileFromSupabase()
      .then((profile) => {
        if (mounted) setDraft({ ...profile });
      })
      .catch((reason) => {
        if (mounted)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load profile.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [session?.user.id]);
  const save = async () => {
    if (uploading || saving || loading || !session) return;
    if (!draft.name.trim()) {
      setError("Enter your name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateProfile({ ...draft, name: draft.name.trim() });
      if (router.canGoBack()) router.back();
      else router.replace("/profile/me" as never);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not save profile.",
      );
    } finally {
      setSaving(false);
    }
  };
  const pickProfileImage = async (
    kind: "avatar" | "cover",
    source: "camera" | "library",
  ) => {
    if (!session) {
      router.push("/sign-in" as never);
      return;
    }
    if (uploading || saving || loading) return;
    setUploading(true);
    const isAvatar = kind === "avatar";
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        const imageName = isAvatar ? "profile photo" : "cover photo";
        Alert.alert(
          source === "camera" ? "Camera access needed" : "Photo access needed",
          source === "camera"
            ? `Allow camera access to take a ${imageName}.`
            : `Allow photo access to choose a ${imageName}.`,
        );
        return;
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              cameraType: isAvatar
                ? ImagePicker.CameraType.front
                : ImagePicker.CameraType.back,
              allowsEditing: true,
              aspect: isAvatar ? [1, 1] : [3, 1],
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              aspect: isAvatar ? [1, 1] : [3, 1],
              quality: 0.85,
            });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const ext =
        asset.fileName?.split(".").pop()?.toLowerCase() ||
        asset.mimeType?.split("/")[1] ||
        "jpg";
      const uploaded = await uploadMediaFromUri(
        "avatars",
        `${kind}-${Date.now()}.${ext}`,
        asset.uri,
        asset.mimeType || "image/jpeg",
      );
      setField(
        isAvatar ? "avatarUrl" : "coverImageUrl",
        getPublicMediaUrl("avatars", uploaded.path),
      );
    } catch (reason) {
      Alert.alert(
        isAvatar ? "Photo upload failed" : "Cover upload failed",
        reason instanceof Error ? reason.message : "Please try again.",
      );
    } finally {
      setUploading(false);
    }
  };
  const [preview, setPreview] = useState("");
  const [kind, chooseProfileImage] = useState<"avatar" | "cover" | null>(null);
  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      {!!preview && <ProfilePhotoPreview uri={preview} close={() => setPreview("")} />}
      {!!kind && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => chooseProfileImage(null)}
        >
          <SafeAreaView
            style={{ flex: 1, backgroundColor: "white", padding: 18 }}
          >
            <View style={s.header}>
              <Text style={{ fontWeight: "800", fontSize: 22 }}>
                {kind === "cover" ? "Cover photo" : "Profile photo"}
              </Text>
              <Pressable onPress={() => chooseProfileImage(null)}>
                <Text style={{ fontSize: 17 }}>Cancel</Text>
              </Pressable>
            </View>
            {(["library", "camera"] as const).map((mode) => (
              <Pressable
                key={mode}
                style={{ paddingVertical: 18 }}
                onPress={() => {
                  chooseProfileImage(null);
                  setTimeout(() => pickProfileImage(kind, mode), 350);
                }}
              >
                <Text
                  style={{
                    fontSize: 17,
                    fontWeight: "700",
                    color: colors.blue,
                  }}
                >
                  {mode === "camera" ? "Take a photo" : "Upload from library"}
                </Text>
              </Pressable>
            ))}
            <ScrollView
              contentContainerStyle={{
                width: "100%",
                maxWidth: 400,
                alignSelf: "center",
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 16,
              }}
            >
              {Array.from({ length: kind === "cover" ? 10 : 16 }, (_, i) => {
                const uri = defaultsUrl + kind + i + ".jpg";
                const selected = (kind === "avatar" ? draft.avatarUrl : draft.coverImageUrl) === uri;
                return (
                  <Pressable
                    key={uri}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={kind + " " + (i + 1)}
                    style={kind === "cover" ? s.coverTile : s.avatarTile}
                    onPress={() => {
                      setField(
                        kind === "avatar" ? "avatarUrl" : "coverImageUrl",
                        uri,
                      );
                      chooseProfileImage(null);
                    }}
                  >
                    <Image
                      source={identitySource(uri)}
                      resizeMode="contain"
                      style={s.tileImage}
                    />
                    {selected && <View pointerEvents="none" style={s.selectedTile} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.content}
        >
          <View style={s.header}>
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Ionicons name="chevron-back" size={23} color={colors.ink} />
            </Pressable>
            <Text style={s.title}>Edit profile</Text>
            <Pressable
              onPress={save}
              disabled={uploading || saving || loading || !session}
              hitSlop={10}
            >
              <Text
                style={[
                  s.save,
                  !uploading && !saving && !loading && session
                    ? { color: colors.blue }
                    : null,
                ]}
              >
                {saving ? "Saving…" : "Save"}
              </Text>
            </Pressable>
          </View>
          <View style={s.cover}>
            {!!draft.coverImageUrl && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View cover photo"
                style={StyleSheet.absoluteFill}
                onPress={() => setPreview(draft.coverImageUrl)}
              >
                <Image
                  source={identitySource(draft.coverImageUrl)}
                  style={s.tileImage}
                />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change cover photo"
              style={s.coverCamera}
              onPress={() => chooseProfileImage("cover")}
            >
              <Ionicons name="camera-outline" size={22} color="#fff" />
            </Pressable>
          </View>
          <View style={s.avatarWrap}>
            <Pressable
              onPress={() => chooseProfileImage("avatar")}
              style={s.avatar}
            >
              {draft.avatarUrl ? (
                <Image
                  source={identitySource(draft.avatarUrl)}
                  style={s.avatarImage}
                />
              ) : (
                <Ionicons name="person" size={35} color={colors.muted} />
              )}
            </Pressable>
            <Pressable
              accessibilityLabel="Change profile photo"
              hitSlop={7}
              style={s.avatarCamera}
              onPress={() => chooseProfileImage("avatar")}
            >
              <Ionicons name="camera-outline" size={17} color="#fff" />
            </Pressable>
          </View>
          <View style={{ height: 43 }} />
          {(loading || uploading) && (
            <ActivityIndicator color={colors.blue} style={{ marginTop: 16 }} />
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <View
            pointerEvents={loading || saving ? "none" : "auto"}
            style={s.form}
          >
            <Field
              label="Name"
              value={draft.name}
              onChangeText={(value) => setField("name", value)}
            />
            <Field
              label="Bio"
              value={draft.bio}
              onChangeText={(value) => setField("bio", value)}
              multiline
            />
<Places select={v=>setField("location",v)}/>            <Field
              label="Location"
              value={draft.location}
              onChangeText={(value) => setField("location", value)}
            />
            <Field
              label="Website"
              value={draft.website}
              onChangeText={(value) => setField("website", value)}
              keyboardType="url"
              autoCapitalize="none"
            />

            <View style={s.privacy}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={colors.muted}
              />
              <Text style={s.privacyText}>
                Date of birth is not stored on your profile.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline,
  keyboardType,
  autoCapitalize,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  keyboardType?: "default" | "url";
  autoCapitalize?: "none" | "sentences";
  editable?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? "top" : "center"}
        style={[s.input, multiline && s.bioInput]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  flex: { flex: 1 },
  content: { paddingBottom: 40 },
  header: {
    height: 52,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
  },
  title: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  save: { color: colors.muted, fontSize: 14, fontWeight: "700" },
  cover: {
    height: 106,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarTile: { width: "22%", aspectRatio: 1, borderRadius: 16, overflow: "hidden" },
  coverTile: { width: "100%", aspectRatio: 2.5, borderRadius: 16, overflow: "hidden" },
  tileImage: { width: "100%", height: "100%" },
  selectedTile: { ...StyleSheet.absoluteFillObject, borderWidth: 3, borderColor: colors.blue, borderRadius: 16 },
  coverCamera: {
    position: "absolute",
    top: 10,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.48)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: {
    position: "absolute",
    top: 119,
    left: 16,
    width: 80,
    height: 80,
    borderRadius: 40,
    padding: 3,
    backgroundColor: colors.card,
  },
  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.soft,
  },
  avatarImage: { width: "100%", height: "100%", borderRadius: 60 },
  avatarCamera: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  form: { paddingHorizontal: 18, paddingTop: 14 },
  field: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 3,
    marginBottom: 14,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    marginBottom: 3,
    fontFamily: "JakartaSemi",
  },
  input: { minHeight: 40, padding: 0, color: colors.ink, fontSize: 15 },
  bioInput: { minHeight: 62, lineHeight: 21, paddingTop: 3 },
  privacy: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: -7,
  },
  privacyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  error: { color: "#D74747", paddingHorizontal: 21, paddingTop: 12 },
});
