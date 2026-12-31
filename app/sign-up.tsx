import {ProviderLogin} from "../components/ProviderLogin"
import {Pressable,ScrollView} from "../components/TouchFeedback";

import { cleanCode, validEmail } from "../data/authValidation";
import Animated, { FadeInDown } from "react-native-reanimated";
import { FilledIcon as Ionicons } from "../components/FilledIcon";
import { AuthScene, Help, useCooldown } from "../components/AuthScene";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useState } from "react";
import {
  Modal,FlatList,ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { colors, radius } from "../constants/theme";
import { useAuth } from "../data/AuthContext";
import { isValidUsername, normalizeUsername } from "../data/authValidation";
import { PasswordField } from "../components/PasswordField";

const nations:Record<string,[string,number,number]>=require("../assets/nations.json");
const codes=Object.keys(nations).sort((a,b)=>nations[a][0].localeCompare(nations[b][0]));
export default function SignUp() {
  const router = useRouter();
  const { verify, email: initialEmail } = useLocalSearchParams<{
    verify?: string;
    email?: string;
  }>();
  const [stage, setStage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { left, start } = useCooldown();
  const focused = useIsFocused();
  const [fieldMode, mode] = useState<"idle" | "typing" | "secret">("idle");
  const [look, track] = useState(0);
  const {
    session,
    loading: authLoading,
    signUp,
    checkUsername,
    verifySignUpCode,
    resendSignUpCode,
  } = useAuth();
  const [fullName, setFullName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState(initialEmail || "");
  const [country,choose]=useState(()=>{
    try {
      const zones:Record<string,string>={"Africa/Accra":"GH","Africa/Lagos":"NG","Africa/Nairobi":"KE","Africa/Kampala":"UG","Africa/Johannesburg":"ZA"};
      return zones[Intl.DateTimeFormat().resolvedOptions().timeZone]||"";
    }catch{return ""}
  }),[picker,open]=useState(false),[search,find]=useState("");
  const [location, setLocation] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [awaitingCode, setAwaitingCode] = useState(verify === "yes");
  const [verificationCode, setVerificationCode] = useState("");
  const [error, setError] = useState("");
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
    setError("");
    setMessage("");
    if (stage === 0) {
      if (!fullName.trim() || !lastName.trim()) {
        setError("Enter your full name and last name.");
        return;
      }
      if (!isValidUsername(username)) {
        setError(
          "Use 3–30 letters, numbers, dots, underscores, or hyphens for your username.",
        );
        return;
      }
      setBusy(true);
      try {
        if (!(await checkUsername(normalizeUsername(username)))) {
          setError("That username is already taken.");
          return;
        }
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : "Could not check username availability.",
        );
        return;
      } finally {
        setBusy(false);
      }
      setStage(1);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (!fullName.trim() || !lastName.trim() || !email.trim()) {
      setError("Enter your full name, last name, and email address.");
      return;
    }
    if (!isValidUsername(username)) {
      setError(
        "Use 3–30 letters, numbers, dots, underscores, or hyphens for your username.",
      );
      return;
    }
    if(!country){setError("Choose your country.");return;}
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
      const result = await signUp({
        fullName,
        lastName,
        username: normalizeUsername(username),
        email,
        location,country,
        password,
      });
      if (result.needsEmailConfirmation) {
        setAwaitingCode(true);
        start();
      }
    } catch (reason) {
      if (
        reason instanceof Error &&
        reason.message.includes("username is already taken")
      )
        setStage(0);
      setError(
        reason instanceof Error
          ? reason.message
          : "We couldn't create your account. Check your details and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmEmail = async () => {
    setError("");
    if (!validEmail(email)) {
      setError("Enter your email address.");
      return;
    }
    if (verificationCode.trim().length < 6) {
      setError("Enter the verification code from your email.");
      return;
    }
    setBusy(true);
    try {
      await verifySignUpCode(email, verificationCode);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "We couldn't verify your email. Check the code and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setError("");
    if (!validEmail(email)) {
      setError("Enter your email address.");
      return;
    }
    setResending(true);
    try {
      await resendSignUpCode(email);
      start();
      setVerificationCode("");
      setMessage("Check your inbox and spam folder for the latest code.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "We couldn't resend the verification code. Try again.",
      );
    } finally {
      setResending(false);
    }
  };

  const field = (
    label: string,
    value: string,
    setter: (next: string) => void,
    placeholder: string,
    options: { email?: boolean; secure?: boolean; username?: boolean } = {},
  ) => (
    <View style={s.field} key={label}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          marginBottom: 6,
        }}
      >
        <Ionicons
          name={
            options.secure
              ? "lock-closed-outline"
              : options.email
                ? "mail-outline"
                : options.username
                  ? "at-outline"
                  : "person-outline"
          }
          size={16}
          color={colors.blue}
        />
        <Text style={{ fontFamily: "JakartaSemi", color: colors.ink }}>
          {label}
        </Text>
      </View>
      {options.secure ? (
        <PasswordField
          value={value}
          onFocus={() => mode(options.secure ? "secret" : "typing")}
          onBlur={() => mode("idle")}
          onChangeText={(v) => {
            setter(v);
            setError("");
            mode(options.secure ? "secret" : "typing");
            if (!options.secure) track(Math.min(6, Math.floor(v.length / 2)));
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          wrapperStyle={s.passwordWrap}
          inputStyle={s.passwordInput}
        />
      ) : (
        <TextInput
          value={value}
          onFocus={() => mode(options.secure ? "secret" : "typing")}
          onBlur={() => mode("idle")}
          onChangeText={(v) => {
            setter(v);
            setError("");
            mode(options.secure ? "secret" : "typing");
            if (!options.secure) track(Math.min(6, Math.floor(v.length / 2)));
          }}
          autoCapitalize={options.email || options.username ? "none" : "words"}
          autoCorrect={false}
          autoComplete={
            options.email ? "email" : options.username ? "username-new" : "off"
          }
          keyboardType={options.email ? "email-address" : "default"}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={s.input}
        />
      )}
    </View>
  );

  return (
    <AuthScene
      mood={session ? "happy" : busy ? "waiting" : error ? "sad" : fieldMode}
      look={look}
      progress={awaitingCode ? 3 : stage + 1}
      index={awaitingCode ? 2 : stage}
      back={() =>
        stage === 1 && !awaitingCode
          ? setStage(0)
          : router.canGoBack()
            ? router.back()
            : router.replace("/welcome")
      }
    >
      <View style={s.form}>
        <Text style={s.eyebrow}>
          JOIN THE COMMUNITY · {awaitingCode ? 3 : stage + 1} / 3
        </Text>
        <Text style={s.title}>
          {awaitingCode
            ? "Verify your email"
            : stage === 0
              ? "Create your account"
              : "Secure your account"}
        </Text>
        <Text style={s.subtitle}>
          {awaitingCode
            ? "Enter your email code or request a new one below."
            : "Set up your Brelap profile to connect with the community."}
        </Text>
        {awaitingCode ? (
          <>
            {verify === "yes" ? (
              field("Email address", email, setEmail, "you@example.com", {
                email: true,
              })
            ) : (
              <Text style={s.subtitle}>{email}</Text>
            )}
            <Text style={s.label}>Verification code</Text>
            <TextInput
              value={verificationCode}
              onChangeText={(v) => {
                setVerificationCode(cleanCode(v));
                setError("");
                track(v.length);
                mode("typing");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={10}
              placeholder="Enter your email code"
              placeholderTextColor={colors.muted}
              style={s.input}
            />
            <Pressable
              disabled={left > 0 || resending || busy}
              onPress={() => void resendCode()}
              style={s.resend}
            >
              <Text style={s.resendText}>
                {left
                  ? "Resend code · " + left + "s"
                  : resending
                    ? "Sending…"
                    : "Resend code"}
              </Text>
            </Pressable>
            <Help>
              Check spam and confirm the address. Use only the newest code. If
              your email contains a confirmation link, open it on this phone.
            </Help>
            <Pressable
              onPress={() => {
                setAwaitingCode(false);
                setVerificationCode("");
                setError("");
                setMessage("");
              }}
              style={s.resend}
            >
              <Text style={s.resendText}>Edit account details</Text>
            </Pressable>
          </>
        ) : stage === 0 ? (
          <>
            <ProviderLogin/>
            {field(
              "Full name",
              fullName,
              setFullName,
              "Your first and middle names",
            )}
            {field("Last name", lastName, setLastName, "Your last name")}
            {field("Username", username, setUsername, "Choose a username", {
              username: true,
            })}
            <Text style={s.hint}>
              3–30 characters: letters, numbers, dots, underscores, or hyphens.
            </Text>
          </>
        ) : (
          <>
            {field("Email address", email, setEmail, "you@example.com", {
              email: true,
            })}
            <Pressable onPress={()=>open(true)} style={{padding:15,borderRadius:16,backgroundColor:colors.soft,flexDirection:"row",justifyContent:"space-between"}}><Text style={{fontWeight:"600"}}>{country?nations[country][0]:"Choose your country"}</Text><Ionicons name="chevron-down" size={18}/></Pressable>
            <Modal visible={picker} animationType="slide" onRequestClose={()=>open(false)}>
            <SafeAreaView style={{flex:1,paddingTop:24}}><View style={{padding:20,flex:1}}>
            <Pressable onPress={()=>open(false)}><Text style={{color:colors.blue,fontSize:16}}>Cancel</Text></Pressable>
            <Text style={{fontSize:26,fontWeight:"700",marginVertical:16}}>Your country</Text>
            <TextInput placeholder="Search countries" value={search} onChangeText={find} style={{backgroundColor:colors.soft,padding:14,borderRadius:15}}/>
            <FlatList keyboardShouldPersistTaps="handled" data={codes.filter(c=>nations[c][0].toLowerCase().includes(search.trim().toLowerCase()))} keyExtractor={c=>c} renderItem={({item})=><Pressable style={{paddingVertical:15}} onPress={()=>{choose(item);open(false);find("")}}><Text style={{fontSize:16}}>{nations[item][0]}</Text></Pressable>}/>
            </View></SafeAreaView></Modal>
            <Pressable
              accessibilityState={{ expanded }}
              onPress={() => setExpanded(!expanded)}
              style={{
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={s.resendText}>Location (optional)</Text>
              {expanded ? (
                <Ionicons name="caret-up" color={colors.blue} size={18} />
              ) : (
                <Ionicons name="caret-down" color={colors.blue} size={18} />
              )}
            </Pressable>
            {expanded && (
              <Animated.View entering={FadeInDown.duration(180)}>
                {field(
                  "Location (optional)",
                  location,
                  setLocation,
                  "City or area",
                )}
              </Animated.View>
            )}
            {field("Password", password, setPassword, "At least 8 characters", {
              secure: true,
            })}
            {field(
              "Confirm password",
              confirmPassword,
              setConfirmPassword,
              "Enter your password again",
              { secure: true },
            )}
          </>
        )}
        {!awaitingCode && stage === 1 && validEmail(email) && (
          <Pressable
            onPress={() => {
              setAwaitingCode(true);
              setError("");
            }}
            style={s.resend}
          >
            <Text style={s.resendText}>I already have a verification code</Text>
          </Pressable>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {!!message && (
          <Text accessibilityRole="alert" style={s.message}>
            {message}
          </Text>
        )}
        <Pressable
          disabled={busy || authLoading || resending}
          onPress={awaitingCode ? confirmEmail : submit}
          style={[s.primary, (busy || authLoading || resending) && s.disabled]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.primaryText}>
              {awaitingCode
                ? "Verify email"
                : stage === 0
                  ? "Continue"
                  : "Create account"}
            </Text>
          )}

        </Pressable>
        <View style={s.signinRow}>
          <Text style={s.signinPrompt}>Already have an account?</Text>
          <Pressable onPress={() => router.replace("/sign-in" as never)}>
            <Text style={s.signinLink}> Sign in</Text>
          </Pressable>
        </View>
      </View>
    </AuthScene>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.card },
  content: { flexGrow: 1, padding: 24 },
  back: { padding: 8, alignSelf: "flex-start", marginLeft: -8, marginTop: 4 },
  backText: { color: colors.blue, fontFamily: "JakartaSemi", fontSize: 15 },
  form: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingBottom: 36,
  },
  eyebrow: {
    textAlign: "left",
    color: colors.blue,
    fontSize: 11,
    fontFamily: "JakartaBold",
    letterSpacing: 1.5,
    marginTop: 13,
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
    marginBottom: 12,
  },
  field: { marginTop: 12 },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontFamily: "JakartaBold",
    marginBottom: 7,
  },
  input: {
    fontFamily: "Jakarta",
    minHeight: 50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    color: colors.ink,
    backgroundColor: colors.soft,
  },
  passwordWrap: { backgroundColor: colors.soft, borderWidth: 0 },
  passwordInput: { fontFamily: "Jakarta", fontSize: 14 },
  hint: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 },
  error: { color: "#D74747", fontSize: 13, lineHeight: 19, marginTop: 14 },
  message: { color: colors.green, fontSize: 13, lineHeight: 19, marginTop: 14 },
  primary: {
    flexDirection: "row",
    gap: 10,
    minHeight: 56,
    borderRadius: 15,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 19,
  },
  primaryText: { color: "#fff", fontSize: 16, fontFamily: "JakartaBold" },
  signinRow: { flexDirection: "row", justifyContent: "center", marginTop: 20 },
  signinPrompt: { color: colors.muted, fontSize: 13 },
  signinLink: { color: colors.blue, fontSize: 13, fontFamily: "JakartaBold" },
  resend: { alignSelf: "center", padding: 10, marginTop: 7 },
  resendText: { color: colors.blue, fontSize: 13, fontFamily: "JakartaSemi" },
  disabled: { opacity: 0.6 },
});
