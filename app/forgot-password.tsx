import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  LockKeyhole,
  UserRound,
} from "lucide-react-native";
import { cleanCode, validEmail } from "../data/authValidation";
import Animated, { FadeInDown } from "react-native-reanimated";
import { AuthScene, Help, useCooldown } from "../components/AuthScene";
import { useIsFocused } from "@react-navigation/native";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { colors, radius } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { PasswordField } from "../components/PasswordField";

export default function ForgotPassword() {
  const { left, start } = useCooldown();
  const router = useRouter();
  const { requestPasswordReset, verifyPasswordResetCode, updatePassword } =
    useAuth();
  const [step, setStep] = useState<"email" | "code" | "password" | "done">(
    "email",
  );
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (step === "email") {
      if (!validEmail(email)) {
        setError("Enter the email address connected to your account.");
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(email);
        start();
        setCode("");
        setStep("code");
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "We couldn't send the reset code. Try again.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === "code") {
      if (code.trim().length < 6) {
        setError("Enter the reset code from your email.");
        return;
      }
      setBusy(true);
      try {
        await verifyPasswordResetCode(email, code);
        setStep("password");
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "We couldn't verify that code. Check it and try again.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    if (password.length < 8) {
      setError("Choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await updatePassword(password);
      setStep("done");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "We couldn't update your password. Request a new code and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScene
      index={["email", "code", "password", "done"].indexOf(step)}
      mood={
        step === "done"
          ? "happy"
          : busy
            ? "waiting"
            : error
              ? "sad"
              : step === "password"
                ? "secret"
                : "idle"
      }
      back={() =>
        router.canGoBack() ? router.back() : router.replace("/welcome")
      }
    >
      <View style={s.form}>
        <Text style={s.eyebrow}>ACCOUNT RECOVERY</Text>
        <Text style={s.title}>
          {step === "done"
            ? "Password updated"
            : step === "password"
              ? "Choose a new password"
              : "Reset your password"}
        </Text>
        <Text style={s.subtitle}>
          {step === "email"
            ? "Enter your email and we’ll send a verification code."
            : step === "code"
              ? `If this address is registered, check ${email.trim().toLowerCase()} for a code or reset link.`
              : step === "password"
                ? "Use at least 8 characters for your new password."
                : "Your password has been changed. You can sign in with it now."}
        </Text>
        {step === "email" && (
          <>
            <Text style={s.label}>Email address</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              style={s.input}
            />
          </>
        )}
        {step === "code" && (
          <>
            <Text style={s.label}>Reset code</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={10}
              value={code}
              onChangeText={(v) => {
                setError("");
                setCode(cleanCode(v));
              }}
              placeholder="Enter your email code"
              placeholderTextColor={colors.muted}
              style={s.input}
            />
            <Pressable
              disabled={busy}
              onPress={() => {
                setError("");
                setStep("email");
              }}
              style={s.returnLink}
            >
              <Text style={s.returnText}>Change email address</Text>
            </Pressable>
          </>
        )}
        {step === "password" && (
          <>
            <Text style={s.label}>New password</Text>
            <PasswordField
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              placeholderTextColor={colors.muted}
              wrapperStyle={s.passwordWrap}
              inputStyle={s.passwordInput}
            />
            <Text style={[s.label, { marginTop: 15 }]}>
              Confirm new password
            </Text>
            <PasswordField
              autoComplete="new-password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Enter it again"
              placeholderTextColor={colors.muted}
              wrapperStyle={s.passwordWrap}
              inputStyle={s.passwordInput}
            />
          </>
        )}
        {step === "email" && (
          <Pressable
            style={s.returnLink}
            onPress={() => {
              if (!validEmail(email)) {
                setError("Enter the email address connected to your account.");
                return;
              }
              setError("");
              setStep("code");
            }}
          >
            <Text style={s.returnText}>I already have a reset code</Text>
          </Pressable>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {step === "code" && (
          <Help>
            Check spam and use the newest code. If your email contains a reset
            link, open it on this phone. If you used a different address, change
            it above.
          </Help>
        )}
        {step === "code" && (
          <Pressable
            disabled={busy || left > 0}
            onPress={async () => {
              setError("");
              setBusy(true);
              try {
                await requestPasswordReset(email);
                start();
                setCode("");
              } catch (reason) {
                setError(
                  reason instanceof Error
                    ? reason.message
                    : "We couldn't resend the reset code. Try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
            style={s.returnLink}
          >
            <Text style={s.returnText}>
              {left
                ? "Resend code · " + left + "s"
                : busy
                  ? "Sending…"
                  : "Resend code"}
            </Text>
          </Pressable>
        )}
        <Pressable
          disabled={busy}
          onPress={step === "done" ? () => router.replace("/") : submit}
          style={[s.primary, busy && s.disabled]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.primaryText}>
              {step === "email"
                ? "Send reset code"
                : step === "code"
                  ? "Verify code"
                  : step === "password"
                    ? "Save new password"
                    : "Continue"}
            </Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => router.replace("/sign-in" as never)}
          style={s.returnLink}
        >
          <Text style={s.returnText}>Back to username sign in</Text>
        </Pressable>
      </View>
    </AuthScene>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { flexGrow: 1, padding: 24, justifyContent: "center" },
  back: { position: "absolute", top: 18, left: 22, padding: 8, zIndex: 1 },
  backText: { color: colors.blue, fontFamily: "JakartaSemi", fontSize: 15 },
  form: { width: "100%", maxWidth: 480, alignSelf: "center", paddingTop: 12 },
  eyebrow: {
    color: colors.blue,
    fontSize: 11,
    fontFamily: "JakartaBold",
    letterSpacing: 1.5,
    marginBottom: 9,
  },
  title: { color: colors.ink, fontSize: 31, fontFamily: "JakartaBold" },
  subtitle: {
    fontFamily: "Jakarta",
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 22,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontFamily: "JakartaBold",
    marginBottom: 7,
  },
  input: {
    fontFamily: "Jakarta",
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    color: colors.ink,
  },
  passwordWrap: {},
  passwordInput: { fontFamily: "Jakarta", fontSize: 14 },
  error: { color: "#D74747", fontSize: 13, marginTop: 12 },
  message: { color: colors.green, fontSize: 13, lineHeight: 19, marginTop: 14 },
  primary: {
    flexDirection: "row",
    gap: 10,
    minHeight: 52,
    borderRadius: 28,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  primaryText: { color: "#fff", fontSize: 15, fontFamily: "JakartaBold" },
  returnLink: { alignSelf: "center", padding: 10, marginTop: 12 },
  returnText: { color: colors.blue, fontSize: 12, fontFamily: "JakartaSemi" },
  disabled: { opacity: 0.6 },
});
