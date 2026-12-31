import {ProviderLogin} from "../components/ProviderLogin"

import { cleanCode, validEmail } from "../data/authValidation";
import Animated, { FadeInDown } from "react-native-reanimated";
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import { AuthScene, Help, useCooldown } from "../components/AuthScene";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState, useRef } from "react";
import { Pressable } from "../components/TouchFeedback";
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { colors, radius } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { PasswordField } from "../components/PasswordField";

export default function SignIn() {
  const router = useRouter();
  const passwordRef = useRef<TextInput>(null);
  const focused = useIsFocused();
  const [fieldMode, mode] = useState<"idle" | "typing" | "secret">("idle");
  const [look, track] = useState(0);
  const { session, loading: authLoading, signIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (focused && !authLoading && session) {
      const route = setTimeout(() => router.replace("/"), 930);
      return () => {
        clearTimeout(route);
      };
    }
  }, [focused, authLoading, session, router]);

  const submit = async () => {
    if (busy || session) return;
    setMessage("");
    if (username.trim().length < 3 || !password) {
      setMessage("Enter your username and password.");
      return;
    }
    setBusy(true);
    try {
      await signIn(username, password);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Username or password is incorrect.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScene
      mood={session ? "happy" : busy ? "waiting" : message ? "sad" : fieldMode}
      look={look}
      index={0}
      back={() =>
        router.canGoBack() ? router.back() : router.replace("/welcome")
      }
    >
      <View style={s.form}>
        <Text style={s.title}>Sign in to Brelap</Text>
        <Text style={s.subtitle}>
          Use your username or email and password to continue.
        </Text>
        <Text style={s.label}>Username or email</Text>
        <View
          style={[
            s.inputRow,
            fieldMode === "typing" && { borderColor: colors.blue },
          ]}
        >
          <Ionicons name="person" color={colors.blue} size={20} />
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            value={username}
            onFocus={() => mode("typing")}
            onBlur={() => mode("idle")}
            onChangeText={(v) => {
              setUsername(v);
              setMessage("");
              track(Math.min(6, Math.floor(v.length / 3)));
              mode("typing");
            }}
            blurOnSubmit={false}
            onSubmitEditing={() => passwordRef.current?.focus()}
            placeholder="Your username or email"
            placeholderTextColor={colors.muted}
            style={s.input}
            returnKeyType="next"
          />
        </View>
        <Text style={s.label}>Password</Text>
        <View
          style={[
            s.inputRow,
            fieldMode === "secret" && { borderColor: colors.blue },
          ]}
        >
          <Ionicons name="lock-closed" color={colors.blue} size={20} />
          <PasswordField
            ref={passwordRef}
            autoComplete="password"
            value={password}
            onFocus={() => mode("secret")}
            onBlur={() => mode("idle")}
            onChangeText={(v) => {
              setPassword(v);
              setMessage("");
              mode("secret");
            }}
            onSubmitEditing={submit}
            placeholder="Your password"
            placeholderTextColor={colors.muted}
            wrapperStyle={s.passwordWrap}
            inputStyle={s.passwordInput}
            returnKeyType="go"
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginBottom: 16,
          }}
        >
          <Pressable
            style={{ paddingVertical: 9 }}
            onPress={() =>
              router.push({
                pathname: "/sign-up",
                params: {
                  verify: "yes",
                  email: validEmail(username) ? username.trim() : "",
                },
              })
            }
          >
            <Text style={s.forgotText}>Verify your email</Text>
          </Pressable>
          <Pressable
            style={{ paddingVertical: 9 }}
            onPress={() =>
              router.push({
                pathname: "/forgot-password",
                params: validEmail(username) ? { email: username.trim() } : {},
              })
            }
          >
            <Text style={s.forgotText}>Forgot password?</Text>
          </Pressable>
        </View>
        {!!message && (
          <Text accessibilityRole="alert" style={s.message}>
            {message}
          </Text>
        )}
        <Pressable
          disabled={busy || authLoading || !!session}
          onPress={submit}
          style={[s.primary, (busy || authLoading) && s.disabled]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.primaryText}>
              {session ? "Welcome back" : "Sign in"}
            </Text>
          )}

        </Pressable>
        <ProviderLogin/>
        <View style={s.signupRow}>
          <Text style={s.signupPrompt}>New to Brelap?</Text>
          <Pressable onPress={() => router.push("/sign-up" as never)}>
            <Text style={s.signupLink}> Create an account</Text>
          </Pressable>
        </View>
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
    textAlign: "left",
    color: colors.blue,
    fontSize: 11,
    fontFamily: "JakartaBold",
    letterSpacing: 1.5,
    marginBottom: 9,
  },
  title: {
    textAlign: "left",
    color: colors.ink,
    fontSize: 29,
    fontFamily: "JakartaBold",
    letterSpacing: -1.3,
  },
  subtitle: {
    fontFamily: "Jakarta",
    textAlign: "left",
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 24,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontFamily: "JakartaBold",
    marginBottom: 7,
  },
  inputRow: {
    borderColor: "#DCE4F1",
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.soft,
    paddingHorizontal: 16,
    minHeight: 58,
    borderRadius: 15,
    marginBottom: 12,
  },
  input: {
    fontFamily: "Jakarta",
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 54,
  },
  passwordWrap: {
    flex: 1,
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingHorizontal: 0,
  },
  passwordInput: { fontFamily: "Jakarta", fontSize: 16 },
  forgot: {
    alignSelf: "flex-end",
    paddingVertical: 4,
    marginTop: -9,
    marginBottom: 13,
  },
  forgotText: { color: colors.blue, fontSize: 12, fontFamily: "JakartaSemi" },
  message: { color: "#D74747", fontSize: 13, lineHeight: 19, marginBottom: 12 },
  primary: {
    flexDirection: "row",
    gap: 10,
    minHeight: 56,
    borderRadius: 15,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 3,
  },
  primaryText: { color: "#fff", fontSize: 16, fontFamily: "JakartaBold" },
  signupRow: { flexDirection: "row", justifyContent: "center", marginTop: 21 },
  signupPrompt: { color: colors.muted, fontSize: 13 },
  signupLink: { color: colors.blue, fontSize: 13, fontFamily: "JakartaBold" },
  disabled: { opacity: 0.6 },
});
