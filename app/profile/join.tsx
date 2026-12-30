import { CardBackdrop } from "../../components/CardBackdrop";
import {Dialog as Alert} from "../../components/Dialogs"
import {Places} from "../../components/Places"
import Motion, { FadeInDown } from "react-native-reanimated";
import { FilledIcon as Ionicons } from "../../components/FilledIcon";
import * as ImagePicker from "expo-image-picker";
import { Pressable } from "../../components/TouchFeedback";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Animated,
  Easing,
  ActivityIndicator,
} from "react-native";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import { colors, radius } from "../../constants/theme";
import { ProfileDetailShell } from "../../components/ProfileDetailShell";
import {
  listMyVendorApplications,
  submitVendorApplication,
  uploadMediaFromUri,
} from "../../data/fixoraRepository";

type Role = "repairer" | "vendor";
type DocumentKind = "ghana_card" | "selfie" | "business_document";
const roles: Array<{
  key: Role;
  title: string;
  copy: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}> = [
  {
    key: "repairer",
    title: "Join as a repairer",
    copy: "Get trusted repair jobs and show customers what you can do.",
    icon: "construct",
    tint: "#2D7FF9",
  },
  {
    key: "vendor",
    title: "Join as a vendor",
    copy: "List phones and accessories, then grow your shop on Fixora.",
    icon: "bag-handle",
    tint: "#111827",
  },
];

export default function Join() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("repairer");
  const [step, setStep] = useState(0);
  const [shopName, setShopName] = useState("");
  const [area, setArea] = useState("");
  const [ghanaCard, setGhanaCard] = useState("");
  const [selfie, setSelfie] = useState("");
  const [businessDocument, setBusinessDocument] = useState("");
  const [consent, setConsent] = useState(false);
  const [application, setApplication] = useState<any | null>(null);
  const [applicationLoading, setApplicationLoading] = useState(true);
  const [uploading, setUploading] = useState<DocumentKind | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const float = useRef(new Animated.Value(0)).current;
  const complete = Boolean(
    consent &&
    shopName.trim().length > 1 &&
    (role === "vendor" || (ghanaCard && selfie && businessDocument)),
  );
  const roleLabel = role === "repairer" ? "repairer" : "vendor";

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [float]);

  useEffect(() => {
    let active = true;
    listMyVendorApplications()
      .then((rows) => {
        if (!active || !rows.length) return;
        const latest = rows[0] as any;
        setApplication(latest);
        setRole(latest.application_type === "vendor" ? "vendor" : "repairer");
        setShopName(latest.business_name || "");
        setArea(latest.location || "");
        setGhanaCard(latest.ghana_card_url || "");
        setSelfie(latest.selfie_url || "");
        setBusinessDocument(latest.business_document_url || "");
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load your application status.",
          );
      })
      .finally(() => {
        if (active) setApplicationLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pickAndUploadDocument = async (
    kind: DocumentKind,
    source: "camera" | "library",
  ) => {
    try {
      setError("");
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          source === "camera" ? "Camera access needed" : "Photo access needed",
          source === "camera"
            ? "Allow camera access to capture this verification image."
            : "Allow photo access to select this verification image.",
        );
        return;
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              cameraType:
                kind === "selfie"
                  ? ImagePicker.CameraType.front
                  : ImagePicker.CameraType.back,
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ImagePicker.MediaTypeOptions.Images,
              allowsEditing: true,
              quality: 0.85,
            });
      if (result.canceled || !result.assets[0]) return;
      setUploading(kind);
      const asset = result.assets[0];
      const extension =
        asset.fileName?.split(".").pop()?.toLowerCase() || "jpg";
      const uploaded = await uploadMediaFromUri(
        "verification-documents",
        `applications/${kind}-${Date.now()}.${extension}`,
        asset.uri,
        asset.mimeType || "image/jpeg",
      );
      if (kind === "ghana_card") setGhanaCard(uploaded.path);
      else if (kind === "selfie") setSelfie(uploaded.path);
      else setBusinessDocument(uploaded.path);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not upload this document.",
      );
    } finally {
      setUploading("");
    }
  };
  const uploadDocument = (kind: DocumentKind) => {
    const label =
      kind === "ghana_card"
        ? "Ghana Card"
        : kind === "selfie"
          ? "Selfie"
          : "Business media";
    Alert.alert(
      `Add ${label}`,
      "Choose the camera or a photo from your library.",
      [
        {
          text: "Camera",
          onPress: () => {
            void pickAndUploadDocument(kind, "camera");
          },
        },
        {
          text: "Photo library",
          onPress: () => {
            void pickAndUploadDocument(kind, "library");
          },
        },
        { text: "Cancel", style: "cancel" },
      ],
    );
  };

  const submitApplication = async () => {
    if (!complete || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const submitted = await submitVendorApplication({
        business_name: shopName.trim(),
        application_type: role,
        location: area.trim() || undefined,
        ...(role === "repairer"
          ? {
              ghana_card_url: ghanaCard,
              selfie_url: selfie,
              business_document_url: businessDocument,
            }
          : {}),
      });
      const rows = await listMyVendorApplications();
      setApplication((rows as any[])[0] || submitted);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not submit your application.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (application) {
    const rawStatus = String(
      application.status ||
        application.application_status ||
        application.review_status ||
        "",
    );
    const status = rawStatus
      ? rawStatus.replace(/[_-]/g, " ")
      : "status unavailable";
    return (
      <ProfileDetailShell
        title="Join Fixora"
        eyebrow="APPLICATION STATUS"
        subtitle={`Your ${application.application_type || roleLabel} application is ${status}.`}
      >
        <View style={s.success}>
          <Animated.View
            style={[
              s.successIcon,
              {
                transform: [
                  {
                    translateY: float.interpolate({
                      inputRange: [0, 1],
                      outputRange: [3, -3],
                    }),
                  },
                ],
              },
            ]}
          >
            <Ionicons
              name={
                rawStatus.toLowerCase() === "approved"
                  ? "checkmark"
                  : "time-outline"
              }
              size={35}
              color="#fff"
            />
          </Animated.View>
          <Text style={s.successTitle}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </Text>
          <Text style={s.successCopy}>
            Application for {application.business_name || shopName}. The status
            above is the latest status returned for your saved application.
          </Text>
          {application.application_type === "vendor" &&
            rawStatus.toLowerCase() === "approved" && (
              <Pressable
                onPress={() => router.push("/vendor-shop" as never)}
                style={s.cta}
              >
                <Text style={s.ctaText}>Set up your shop</Text>

              </Pressable>
            )}
          <Pressable
            onPress={() => {
              setApplication(null);
              setStep(1);
            }}
            style={s.secondaryButton}
          >
            <Text style={s.secondaryText}>Review application</Text>
          </Pressable>
        </View>
      </ProfileDetailShell>
    );
  }

  if (applicationLoading)
    return (
      <ProfileDetailShell
        title="Join Fixora"
        eyebrow="GROW WITH THE COMMUNITY"
        subtitle="Checking your application status."
      >
        <ActivityIndicator color={colors.blue} style={{ marginTop: 40 }} />
      </ProfileDetailShell>
    );

  return (
    <ProfileDetailShell
      title="Join Fixora"
      eyebrow="GROW WITH THE COMMUNITY"
      subtitle={
        step === 0
          ? "Choose the path that fits what you do best."
          : "Tell us about your " + roleLabel + " work."
      }
    >
      {step === 0 ? (
        <>
          <Text style={s.sectionTitle}>Choose your path</Text>
          <Motion.View entering={FadeInDown.duration(220)} style={s.roleStack}>
            {roles.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: role === item.key }}
                onPress={() => setRole(item.key)}
                style={[s.roleCard, role === item.key && s.roleCardActive]}
              ><CardBackdrop radius={21} pattern="glass" strength={0.29} />
                <View
                  style={[
                    s.roleIcon,
                    {
                      backgroundColor:
                        role === item.key ? item.tint : colors.soft,
                    },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={23}
                    color={role === item.key ? "#fff" : colors.ink}
                  />
                </View>
                <View style={s.roleCopy}>
                  <Text style={s.roleTitle}>{item.title}</Text>
                  <Text style={s.roleDescription}>{item.copy}</Text>
                </View>
                <Ionicons
                  name={
                    role === item.key ? "radio-button-on" : "radio-button-off"
                  }
                  size={22}
                  color={role === item.key ? colors.blue : colors.line}
                />
              </Pressable>
            ))}
          </Motion.View>
          <View style={s.note}>
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={colors.blue}
            />
            <Text style={s.noteText}>
              Vendors can submit shop details first; repairers complete
              verification during registration.
            </Text>
          </View>
          <Pressable onPress={() => setStep(1)} style={s.cta}>
            <Text style={s.ctaText}>Continue as a {roleLabel}</Text>

          </Pressable>
        </>
      ) : (
        <>
          <View style={s.progressRow}>
            <Text style={s.progressLabel}>
              {role === "vendor" ? "Shop application" : "Verification details"}
            </Text>
            <Text style={s.progressCount}>2 of 2</Text>
          </View>
          <View style={s.progress}>
            <View style={s.progressFill} />
          </View>
          <Text style={s.formTitle}>
            {role === "repairer" ? "Your repair profile" : "Your shop profile"}
          </Text>
          <Text style={s.formCopy}>
            {role === "vendor"
              ? "Add your shop name and operating area. You can complete verification after review."
              : "Use real details so customers know who they’re working with."}
          </Text>
          <Field
            label={role === "repairer" ? "Repair shop name" : "Shop name"}
            value={shopName}
            onChangeText={setShopName}
            placeholder={
              role === "repairer"
                ? "e.g. K-Tech Repairs"
                : "e.g. Grace Mobile Hub"
            }
            icon="business-outline"
          />
          <Places select={setArea}/>
          <Field
            label="Operating area"
            value={area}
            onChangeText={setArea}
            placeholder="e.g. Osu, Accra"
            icon="location-outline"
          />
          {role === "repairer" && (
            <>
              <Text style={s.sectionTitle}>Verification documents</Text>
              <CaptureRow
                icon="card-outline"
                title="Ghana Card"
                copy="Choose a clear photo of the front of your ID."
                done={Boolean(ghanaCard)}
                busy={uploading === "ghana_card"}
                onPress={() => void uploadDocument("ghana_card")}
                action="Upload ID"
              />
              <CaptureRow
                icon="camera-outline"
                title="Live selfie"
                copy="Take a live selfie to confirm your identity."
                done={Boolean(selfie)}
                busy={uploading === "selfie"}
                onPress={() => void uploadDocument("selfie")}
                action="Take selfie"
              />
              <CaptureRow
                icon="document-text-outline"
                title="Business document"
                copy="Upload a document confirming your shop or repair business."
                done={Boolean(businessDocument)}
                busy={uploading === "business_document"}
                onPress={() => void uploadDocument("business_document")}
                action="Upload file"
              />
            </>
          )}
          <Pressable onPress={() => setConsent(!consent)} style={s.consent}>
            <View style={[s.checkbox, consent && s.checkboxActive]}>
              {consent && <Ionicons name="checkmark" size={14} color="#fff" />}
            </View>
            <Text style={s.consentText}>
              I confirm these details are accurate and I agree to Fixora’s
              community guidelines.
            </Text>
          </Pressable>
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <Pressable
            onPress={() => void submitApplication()}
            disabled={!complete || submitting || Boolean(uploading)}
            style={[
              s.cta,
              (!complete || submitting || Boolean(uploading)) && s.ctaDisabled,
            ]}
          >
            <Text style={s.ctaText}>
              {submitting ? "Submitting…" : "Submit for review"}
            </Text>

          </Pressable>
          <Pressable onPress={() => setStep(0)} style={s.backLink}>
            <Ionicons name="arrow-back" size={16} color={colors.muted} />
            <Text style={s.backText}>Change path</Text>
          </Pressable>
        </>
      )}
    </ProfileDetailShell>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  icon,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={s.inputWrap}>
        <Ionicons name={icon} size={18} color={colors.muted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={s.input}
        />
      </View>
    </View>
  );
}

function CaptureRow({
  icon,
  title,
  copy,
  done,
  busy,
  onPress,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  copy: string;
  done: boolean;
  busy: boolean;
  onPress: () => void;
  action: string;
}) {
  return (
    <View style={[s.capture, done && s.captureDone]}>
      <View style={[s.captureIcon, done && s.captureIconDone]}>
        <Ionicons
          name={done ? "checkmark" : icon}
          size={20}
          color={done ? "#fff" : colors.blue}
        />
      </View>
      <View style={s.captureCopy}>
        <Text style={s.captureTitle}>{title}</Text>
        <Text style={s.captureText}>
          {busy
            ? "Uploading privately…"
            : done
              ? "Uploaded to private verification storage"
              : copy}
        </Text>
      </View>
      <Pressable
        disabled={busy}
        onPress={onPress}
        style={[s.captureButton, done && s.captureButtonDone]}
      >
        <Text style={[s.captureButtonText, done && s.captureButtonTextDone]}>
          {busy ? "…" : done ? "Replace" : action}
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    backgroundColor: colors.ink,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginTop: 20,
  },
  heroOrb: {
    width: 56,
    height: 56,
    borderRadius: 19,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  heroText: { flex: 1 },
  heroTitle: { color: "#fff", fontSize: 16, lineHeight: 21, fontWeight: "800" },
  heroCopy: {
    color: "rgba(255,255,255,.68)",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 24,
    marginBottom: 11,
  },
  roleStack: { gap: 11 },
  roleCard: {
    minHeight: 98,
    padding: 14,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  roleCardActive: {
    borderColor: colors.blue,
    backgroundColor: colors.soft,
  },
  roleIcon: {
    width: 49,
    height: 49,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  roleCopy: { flex: 1 },
  roleTitle: { color: colors.ink, fontSize: 16, fontFamily: "JakartaBold" },
  roleDescription: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  roleMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 7,
  },
  roleMetaText: { color: colors.muted, fontSize: 10, fontWeight: "700" },
  note: {
    flexDirection: "row",
    gap: 8,
    padding: 13,
    borderRadius: 15,
    backgroundColor: colors.soft,
    marginTop: 17,
  },
  noteText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 17 },
  cta: {
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 9,
    marginTop: 19,
  },
  ctaDisabled: { opacity: 0.42 },
  ctaText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 21,
  },
  progressLabel: { color: colors.ink, fontSize: 15, fontWeight: "800" },
  progressCount: { color: colors.blue, fontSize: 11, fontWeight: "800" },
  progress: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.soft,
    marginTop: 9,
  },
  progressFill: {
    width: "100%",
    height: "100%",
    borderRadius: 3,
    backgroundColor: colors.blue,
  },
  formTitle: {
    color: colors.ink,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginTop: 23,
  },
  formCopy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  field: { marginTop: 17 },
  fieldLabel: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 7,
  },
  inputWrap: {
    height: 50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 15,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  input: { flex: 1, color: colors.ink, fontSize: 13 },
  capture: {
    minHeight: 78,
    padding: 11,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 9,
  },
  captureDone: {
    borderColor: colors.blue,
    backgroundColor: colors.soft,
  },
  captureIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: colors.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  captureIconDone: { backgroundColor: colors.blue },
  captureCopy: { flex: 1 },
  captureTitle: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  captureText: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 14,
    marginTop: 3,
  },
  captureButton: {
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 8,
    backgroundColor: colors.soft,
  },
  captureButtonDone: { backgroundColor: "transparent" },
  captureButtonText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  captureButtonTextDone: { color: colors.blue },
  consent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    marginTop: 8,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: { borderColor: colors.blue, backgroundColor: colors.blue },
  consentText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 17 },
  error: { color: colors.accent, fontSize: 12, marginTop: 12 },
  backLink: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 17,
    padding: 8,
  },
  backText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  success: {
    alignItems: "center",
    padding: 24,
    borderRadius: 23,
    backgroundColor: colors.soft,
    marginTop: 20,
  },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 26,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    color: colors.ink,
    fontSize: 21,
    fontWeight: "800",
    marginTop: 18,
  },
  successCopy: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 7,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 11,
    marginTop: 18,
  },
  secondaryText: { color: colors.ink, fontSize: 12, fontWeight: "800" },
});
