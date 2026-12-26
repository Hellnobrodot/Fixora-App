import { useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { colors, radius } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { PasswordField } from "../components/PasswordField";

export default function ForgotPassword() {
  const router = useRouter();
  const { requestPasswordReset, verifyPasswordResetCode, updatePassword } = useAuth();
  const [step, setStep] = useState<"email" | "code" | "password" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (step === "email") {
      if (!email.trim() || !email.includes("@")) {
        setError("Enter the email address connected to your account.");
        return;
      }
      setBusy(true);
      try {
        await requestPasswordReset(email);
        setStep("code");
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "We couldn't send the reset code. Try again.");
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
        setError(reason instanceof Error ? reason.message : "We couldn't verify that code. Check it and try again.");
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
      setError(reason instanceof Error ? reason.message : "We couldn't update your password. Request a new code and try again.");
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={s.safe}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Pressable onPress={() => router.back()} style={s.back}><Text style={s.backText}>‹  Back</Text></Pressable>
    <View style={s.form}>
      <Text style={s.eyebrow}>ACCOUNT RECOVERY</Text>
      <Text style={s.title}>{step === "done" ? "Password updated" : step === "password" ? "Choose a new password" : "Reset your password"}</Text>
      <Text style={s.subtitle}>
        {step === "email" ? "Enter your email and we’ll send a verification code." :
          step === "code" ? `Enter the reset code sent to ${email.trim().toLowerCase()}.` :
            step === "password" ? "Use at least 8 characters for your new password." :
              "Your password has been changed. You can sign in with it now."}
      </Text>
      {step === "email" && <>
        <Text style={s.label}>Email address</Text>
        <TextInput autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={colors.muted} style={s.input} />
      </>}
      {step === "code" && <>
        <Text style={s.label}>Reset code</Text>
        <TextInput autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code" keyboardType="number-pad" maxLength={8} value={code} onChangeText={setCode} placeholder="Enter your email code" placeholderTextColor={colors.muted} style={s.input} />
        <Pressable disabled={busy} onPress={() => { setError(""); setStep("email"); }} style={s.returnLink}><Text style={s.returnText}>Change email address</Text></Pressable>
      </>}
      {step === "password" && <>
        <Text style={s.label}>New password</Text>
        <PasswordField autoComplete="new-password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" placeholderTextColor={colors.muted} wrapperStyle={s.passwordWrap} inputStyle={s.passwordInput} />
        <Text style={[s.label, { marginTop: 15 }]}>Confirm new password</Text>
        <PasswordField autoComplete="new-password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Enter it again" placeholderTextColor={colors.muted} wrapperStyle={s.passwordWrap} inputStyle={s.passwordInput} />
      </>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {step === "code" && <Pressable disabled={busy} onPress={async () => {
        setError("");
        setBusy(true);
        try {
          await requestPasswordReset(email);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "We couldn't resend the reset code. Try again.");
        } finally {
          setBusy(false);
        }
      }} style={s.returnLink}><Text style={s.returnText}>{busy ? "Sending…" : "Resend code"}</Text></Pressable>}
      <Pressable disabled={busy || step === "done"} onPress={step === "done" ? undefined : submit} style={[s.primary, (busy || step === "done") && s.disabled]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryText}>{step === "email" ? "Send reset code" : step === "code" ? "Verify code" : step === "password" ? "Save new password" : "Password updated"}</Text>}
      </Pressable>
      <Pressable onPress={() => router.replace("/sign-in" as never)} style={s.returnLink}>
        <Text style={s.returnText}>Back to username sign in</Text>
      </Pressable>
    </View>
  </ScrollView></SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { flexGrow: 1, padding: 24, justifyContent: "center" },
  back: { position: "absolute", top: 18, left: 22, padding: 8, zIndex: 1 },
  backText: { color: colors.blue, fontWeight: "700", fontSize: 15 },
  form: { width: "100%", maxWidth: 480, alignSelf: "center", paddingTop: 28 },
  eyebrow: { color: colors.blue, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginBottom: 9 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 22 },
  label: { color: colors.ink, fontSize: 12, fontWeight: "800", marginBottom: 7 },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, color: colors.ink },
  passwordWrap: {},
  passwordInput: { fontSize: 14 },
  error: { color: "#D74747", fontSize: 13, marginTop: 12 },
  message: { color: colors.green, fontSize: 13, lineHeight: 19, marginTop: 14 },
  primary: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center", marginTop: 18 },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  returnLink: { alignSelf: "center", padding: 10, marginTop: 12 },
  returnText: { color: colors.blue, fontSize: 12, fontWeight: "700" },
  disabled: { opacity: 0.6 },
});
